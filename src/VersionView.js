// B-026: read-only view of one project version (/project/flat/<id>/v/<vid>).
// Fixed band: Compare with draft, Restore into draft, Set as default, Back to draft.
// Save is not available and Launch does not appear; Kode/Flow compile the open version.
import React, { useCallback, useEffect, useState } from 'react';
import AppBar from '@material-ui/core/AppBar';
import Box from '@material-ui/core/Box';
import Button from '@material-ui/core/Button';
import ButtonGroup from '@material-ui/core/ButtonGroup';
import Dialog from '@material-ui/core/Dialog';
import DialogContent from '@material-ui/core/DialogContent';
import FormControlLabel from '@material-ui/core/FormControlLabel';
import Checkbox from '@material-ui/core/Checkbox';
import IconButton from '@material-ui/core/IconButton';
import TextField from '@material-ui/core/TextField';
import Toolbar from '@material-ui/core/Toolbar';
import Typography from '@material-ui/core/Typography';
import Snackbar from '@material-ui/core/Snackbar';
import MuiAlert from '@material-ui/lab/Alert';
import ArrowBackIcon from '@material-ui/icons/ArrowBack';
import CodeIcon from '@material-ui/icons/Code';
import AccountTreeIcon from '@material-ui/icons/AccountTree';
import AceEditor, { diff as DiffEditor } from 'react-ace';
import './aceResolver';
import 'ace-builds/src-noconflict/theme-monokai';

import BuildPanel from './uis/BuildPanel';
import { ConfirmDialog, RegisterVersionDialog, VersionSelector } from './uis/VersionSelector';
import { suggestedVersionName, versionErrorMessage, versionPath } from './versionClient';
import { DRAFT_TAB_SIZE, applyDraftMode, applyDraftModeToSplit } from './versionEditor';

// Faixa clara com texto escuro (o tema do app pinta texto claro): contraste > 7:1.
const BAND_TEXT = '#3e2723';
const bandButton = { color: BAND_TEXT, borderColor: '#8d6e63' };

function SideBySide({ before, after, genjin, name }) {
	const lines = Math.max(String(before).split('\n').length, String(after).split('\n').length);
	const height = `${Math.min(60, Math.max(6, lines + 1) * 1.6)}vh`;
	return (
		<DiffEditor value={[before, after]} mode="text" theme="monokai" width="100%" height={height}
			readOnly name={name} tabSize={DRAFT_TAB_SIZE} setOptions={{ showPrintMargin: false, useWorker: false }}
			onLoad={(split) => applyDraftModeToSplit(split, genjin)} />
	);
}

export function CompareDialog({ open, comparison, onClose, genjin = false }) {
	if (!open) return null;
	const code = comparison && comparison.code;
	const segments = (comparison && comparison.segments) || [];
	// Em ctrl não há /macro/code: o código vem por trigger, em `segments`.
	const showCode = code && (code.changed || code.before || code.after);
	return (
		<Dialog open fullScreen onClose={onClose}>
			<AppBar style={{ position: 'relative', background: '#37474f' }}>
				<Toolbar>
					<IconButton color="inherit" onClick={onClose} aria-label="close"><ArrowBackIcon /></IconButton>
					<Typography variant="h6" style={{ marginLeft: 16, flex: 1 }}>
						{comparison ? `${comparison.before.name || 'versão'} × ${comparison.after.kind === 'draft' ? 'rascunho' : comparison.after.name}` : 'Comparando…'}
					</Typography>
				</Toolbar>
			</AppBar>
			<DialogContent>
				{!comparison && <Typography>Carregando…</Typography>}
				{comparison && comparison.identical && (
					<Typography data-testid="compare-identical">Conteúdo idêntico.</Typography>
				)}
				{comparison && showCode && (
					<>
						<Typography variant="subtitle2">Código {code.changed ? '' : '(sem mudanças)'}</Typography>
						<SideBySide before={code.before} after={code.after} genjin={genjin} name="version-diff" />
					</>
				)}
				{comparison && segments.map((segment, index) => (
					<Box mt={2} key={segment.path} data-testid="compare-segment">
						<Typography variant="subtitle2">
							{segment.label}{segment.change === 'added' ? ' (novo)' : segment.change === 'removed' ? ' (removido)' : ''}
							{segment.truncated ? ' (truncado)' : ''}
						</Typography>
						<SideBySide before={segment.before} after={segment.after} genjin={false} name={`version-diff-${index}`} />
					</Box>
				))}
				{comparison && comparison.segments_truncated && (
					<Typography variant="body2">Só os primeiros {segments.length} de {comparison.segment_count} triggers alterados aparecem.</Typography>
				)}
				{comparison && (
					<Box mt={2} data-testid="compare-changes">
						<Typography variant="subtitle2">Configuração ({comparison.change_count})</Typography>
						{comparison.changes.length === 0 && <Typography variant="body2">Sem mudanças.</Typography>}
						{comparison.changes.map(change => (
							<Typography variant="body2" key={change.path}>
								{change.op} <code>{change.path}</code>: {JSON.stringify(change.before)} → {JSON.stringify(change.after)}
							</Typography>
						))}
					</Box>
				)}
			</DialogContent>
		</Dialog>
	);
}

export default function VersionView({ projectId, versionId, client, getBuild, getRevision, reloadDraft, navigate, theme = 'monokai' }) {
	const [state, setState] = useState({ loading: true, error: null, data: null, list: null });
	const [notice, setNotice] = useState(null);
	const [busy, setBusy] = useState(false);
	const [comparison, setComparison] = useState(undefined);
	const [restoring, setRestoring] = useState(false);
	const [registerFirst, setRegisterFirst] = useState(true);
	const [registerName, setRegisterName] = useState('');
	const [registering, setRegistering] = useState(false);
	const [build, setBuild] = useState({ open: false, code: '' });

	const load = useCallback(() => {
		setState(s => ({ ...s, loading: true }));
		Promise.all([client.get(projectId, versionId), client.list(projectId)])
			.then(([data, list]) => setState({ loading: false, error: null, data, list }))
			.catch(error => setState({ loading: false, error, data: null, list: null }));
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [projectId, versionId]);
	useEffect(load, [load]);
	// Aberta direto pela URL, a página não tem o rascunho em cache: usa a revisão
	// que a lista trouxe (o servidor ainda confere sob lock, 409 se mudou).
	const draftRevision = () => getRevision() || (state.list && state.list.draft && state.list.draft.revision) || null;

	const show = (message, severity = 'success') => setNotice({ message, severity });
	const fail = (error) => { setBusy(false); show(versionErrorMessage(error), 'error'); };

	if (state.loading && !state.data) return <Typography style={{ padding: 24 }}>Carregando versão…</Typography>;
	if (state.error) {
		return (
			<Box p={3} data-testid="version-error">
				<Typography variant="h6">{versionErrorMessage(state.error)}</Typography>
				<Button variant="contained" onClick={() => navigate(versionPath(projectId, null))}>Voltar ao rascunho</Button>
			</Box>
		);
	}
	const version = state.data.version;
	const canManage = state.data.can_manage;
	const macro = (version.document && version.document.macro) || {};
	const genjin = !!(version.document && version.document.genjin);

	const openCompare = () => {
		setComparison(null);
		client.compare(projectId, versionId, 'draft').then(setComparison).catch((e) => { setComparison(undefined); fail(e); });
	};
	const openRestore = () => {
		setRegisterFirst(!!(state.list && state.list.draft && state.list.draft.differs_from_default));
		setRegisterName(`antes-de-restaurar-${suggestedVersionName()}`);
		setRestoring(true);
	};
	const doRestore = () => {
		setBusy(true);
		const expected = draftRevision();
		const before = registerFirst
			? client.create(projectId, { name: registerName, expectedRevision: expected })
			: Promise.resolve(null);
		before
			.then(() => client.restore(projectId, versionId, expected))
			.then((result) => {
				setBusy(false);
				setRestoring(false);
				reloadDraft(() => navigate(versionPath(projectId, null)));
				show(result.unchanged ? 'O rascunho já era igual a esta versão.' : `Rascunho restaurado para "${version.name}".`);
			})
			.catch(fail);
	};
	const doSetDefault = () => {
		setBusy(true);
		client.setDefault(projectId, versionId).then(() => { setBusy(false); show(`"${version.name}" agora é a padrão.`); load(); }).catch(fail);
	};
	const doRegisterDraft = ({ name, description }) => {
		setBusy(true);
		client.create(projectId, { name, description, expectedRevision: draftRevision() })
			.then(() => { setBusy(false); setRegistering(false); show('Versão registrada.'); load(); })
			.catch(fail);
	};
	const compile = (stage) => {
		setBusy(true);
		getBuild({
			id: projectId, stage, version: versionId,
			success: (message) => { setBusy(false); setBuild({ open: true, code: message.build }); },
			error: (message) => { setBusy(false); show(String(message), 'error'); },
		});
	};

	return (
		<Dialog fullScreen open>
			<AppBar style={{ position: 'relative', background: '#4e342e' }}>
				<Toolbar>
					<IconButton edge="start" color="inherit" aria-label="back" onClick={() => navigate(versionPath(projectId, null))}>
						<ArrowBackIcon />
					</IconButton>
					<Typography variant="h6" style={{ marginLeft: 16, flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
						{macro.name}
					</Typography>
					<VersionSelector data={state.list} openVersionId={version.id}
						onOpen={(id) => navigate(versionPath(projectId, id))}
						onRegister={() => setRegistering(true)}
						onManage={() => navigate(versionPath(projectId, null))} />
					<ButtonGroup color="inherit">
						<IconButton color="inherit" title="See Kode (desta versão)" disabled={busy} onClick={() => compile(null)}><CodeIcon /></IconButton>
						{genjin && <IconButton color="inherit" title="Flow (desta versão)" disabled={busy} onClick={() => compile('genjin')}><AccountTreeIcon /></IconButton>}
					</ButtonGroup>
				</Toolbar>
			</AppBar>
			<Box data-testid="version-band" style={{ background: '#fff3e0', color: BAND_TEXT, padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
				<Typography variant="body2" style={{ flex: 1, color: BAND_TEXT }}>
					Versão <b>{version.name}</b>{version.is_default ? ' (★ padrão)' : ''}, somente leitura.
					{version.description ? ` ${version.description}` : ''}
				</Typography>
				<Button size="small" variant="outlined" style={bandButton} disabled={busy} onClick={openCompare}>Comparar com rascunho</Button>
				<Button size="small" variant="outlined" style={bandButton} disabled={busy} onClick={openRestore}>Restaurar no rascunho</Button>
				{canManage && !version.is_default && (
					<Button size="small" variant="outlined" style={bandButton} disabled={busy} onClick={doSetDefault}>Definir como padrão</Button>
				)}
				<Button size="small" variant="contained" disabled={busy} onClick={() => navigate(versionPath(projectId, null))}>Voltar ao rascunho</Button>
			</Box>
			<AceEditor mode="text" theme={theme} value={macro.code || ''} readOnly name="version-code"
				width="100%" height="calc(100vh - 110px)" fontSize={20} showPrintMargin={false} tabSize={DRAFT_TAB_SIZE}
				onLoad={(editor) => applyDraftMode(editor, genjin)}
				setOptions={{ highlightActiveLine: false, useWorker: false }} />

			<CompareDialog open={comparison !== undefined} comparison={comparison} genjin={genjin} onClose={() => setComparison(undefined)} />
			<ConfirmDialog open={restoring} busy={busy} title={`Restaurar "${version.name}" no rascunho?`}
				text="O conteúdo do rascunho será substituído pelo desta versão. O rascunho atual fica guardado num snapshot e pode ser registrado como versão antes."
				confirmLabel="Restaurar" onConfirm={doRestore} onClose={() => setRestoring(false)}>
				<FormControlLabel control={<Checkbox checked={registerFirst} onChange={(e) => setRegisterFirst(e.target.checked)}
					inputProps={{ 'data-testid': 'register-before-restore' }} />}
					label="Registrar o rascunho atual como versão antes" />
				{registerFirst && (
					<TextField fullWidth margin="dense" label="Nome da versão do rascunho atual" value={registerName}
						onChange={(e) => setRegisterName(e.target.value)} />
				)}
			</ConfirmDialog>
			<RegisterVersionDialog open={registering} busy={busy} defaultName={suggestedVersionName()}
				onConfirm={doRegisterDraft} onClose={() => setRegistering(false)} />
			<BuildPanel open={build.open} setOpen={(open) => setBuild({ ...build, open })} code={build.code}
				projectName={`${macro.name} @ ${version.name}`} theme={theme} />
			<Snackbar open={!!notice} autoHideDuration={5000} onClose={() => setNotice(null)}>
				{notice ? <MuiAlert elevation={6} variant="filled" severity={notice.severity}>{notice.message}</MuiAlert> : <span />}
			</Snackbar>
		</Dialog>
	);
}
