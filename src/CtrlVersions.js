// B-027 (SPR-2026-15, decisão 8): visualizador somente leitura das versões de
// um projeto ctrl. As versões ctrl são pontos de restauração do projeto
// inteiro, criados e restaurados pelo agente (MCP); aqui só se navega entre
// elas e se compara com o rascunho. Não há criar, restaurar nem padrão.
import React, { useEffect, useMemo, useState } from 'react';
import AppBar from '@material-ui/core/AppBar';
import Box from '@material-ui/core/Box';
import Button from '@material-ui/core/Button';
import Dialog from '@material-ui/core/Dialog';
import IconButton from '@material-ui/core/IconButton';
import List from '@material-ui/core/List';
import ListItem from '@material-ui/core/ListItem';
import ListItemText from '@material-ui/core/ListItemText';
import Toolbar from '@material-ui/core/Toolbar';
import Typography from '@material-ui/core/Typography';
import ArrowBackIcon from '@material-ui/icons/ArrowBack';
import AceEditor from 'react-ace';
import 'ace-builds/src-noconflict/theme-monokai';

import { CompareDialog } from './VersionView';
import { versionAuthorLabel, versionErrorMessage } from './versionClient';
import { DRAFT_TAB_SIZE, applyDraftMode } from './versionEditor';

export const SECTIONS = [['opening', 'before'], ['main', 'loop'], ['ending', 'after']];

// Árvore task › seção › trigger, nos mesmos caminhos JSON que a busca de código
// (project_code_segments) usa: /macro/tasks/<i>/triggers/<seção>/<j>/action.
export function ctrlTree(macro) {
	const tasks = Array.isArray(macro && macro.tasks) ? macro.tasks : [];
	return tasks.map((task, taskIndex) => {
		const triggers = (task && task.triggers) || {};
		return {
			name: (task && task.name) || `task ${taskIndex + 1}`,
			path: `/macro/tasks/${taskIndex}`,
			sections: SECTIONS.map(([key, label]) => ({
				key, label,
				triggers: (Array.isArray(triggers[key]) ? triggers[key] : []).map((trigger, triggerIndex) => ({
					name: (trigger && trigger.name) || `trigger ${triggerIndex + 1}`,
					path: `/macro/tasks/${taskIndex}/triggers/${key}/${triggerIndex}/action`,
					action: typeof (trigger && trigger.action) === 'string' ? trigger.action : '',
					active: !trigger || trigger.active !== false,
					events: Array.isArray(trigger && trigger.events) ? trigger.events.length : 0,
				})),
			})).filter(section => section.triggers.length > 0),
		};
	});
}

function formatDate(value) {
	return value ? new Date(value).toLocaleString() : '';
}

export default function CtrlVersions({ open, projectId, client, onClose, theme = 'monokai' }) {
	const [list, setList] = useState({ loading: true, error: null, data: null });
	const [selected, setSelected] = useState(null);
	const [version, setVersion] = useState({ loading: false, error: null, data: null });
	const [trigger, setTrigger] = useState(null);
	const [comparison, setComparison] = useState(undefined);
	const [notice, setNotice] = useState(null);

	useEffect(() => {
		if (!open) return;
		setList({ loading: true, error: null, data: null });
		setSelected(null);
		client.list(projectId)
			.then(data => setList({ loading: false, error: null, data }))
			.catch(error => setList({ loading: false, error, data: null }));
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, projectId]);

	useEffect(() => {
		if (!open || selected === null) return;
		setVersion({ loading: true, error: null, data: null });
		setTrigger(null);
		client.get(projectId, selected)
			.then(data => setVersion({ loading: false, error: null, data }))
			.catch(error => setVersion({ loading: false, error, data: null }));
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, projectId, selected]);

	const macro = version.data && version.data.version && version.data.version.document
		? version.data.version.document.macro : null;
	const tree = useMemo(() => ctrlTree(macro), [macro]);
	const dependencies = Array.isArray(macro && macro.dependencies) ? macro.dependencies : [];

	if (!open) return null;

	const openCompare = () => {
		setComparison(null);
		client.compare(projectId, selected, 'draft').then(setComparison).catch(error => {
			setComparison(undefined);
			setNotice(versionErrorMessage(error));
		});
	};

	const versions = (list.data && list.data.versions) || [];

	return (
		<Dialog open fullScreen onClose={onClose}>
			<AppBar style={{ position: 'relative', background: '#37474f' }}>
				<Toolbar>
					<IconButton color="inherit" onClick={onClose} aria-label="fechar versões"><ArrowBackIcon /></IconButton>
					<Typography variant="h6" style={{ marginLeft: 16, flex: 1 }}>Versões (somente leitura)</Typography>
					{selected !== null && version.data && (
						<Button color="inherit" onClick={openCompare}>Comparar com rascunho</Button>
					)}
				</Toolbar>
			</AppBar>
			<Box display="flex" style={{ height: 'calc(100vh - 64px)' }}>
				<Box width={280} style={{ overflowY: 'auto', borderRight: '1px solid #34445e' }} data-testid="ctrl-version-list">
					{list.loading && <Typography style={{ padding: 16 }}>Carregando…</Typography>}
					{list.error && <Typography style={{ padding: 16 }}>{versionErrorMessage(list.error)}</Typography>}
					{list.data && versions.length === 0 && (
						<Typography style={{ padding: 16 }} data-testid="ctrl-versions-empty">
							Nenhuma versão. Em projetos ctrl, pontos de restauração são criados pelo agente (MCP).
						</Typography>
					)}
					<List dense>
						{versions.map(item => (
							<ListItem button key={item.id} selected={item.id === selected} onClick={() => setSelected(item.id)}>
								<ListItemText primary={item.name}
									secondary={`${versionAuthorLabel(item)} · ${formatDate(item.created_at)}`} />
							</ListItem>
						))}
					</List>
				</Box>
				<Box width={320} style={{ overflowY: 'auto', borderRight: '1px solid #34445e' }} data-testid="ctrl-version-tree">
					{version.loading && <Typography style={{ padding: 16 }}>Carregando versão…</Typography>}
					{version.error && <Typography style={{ padding: 16 }}>{versionErrorMessage(version.error)}</Typography>}
					{macro && tree.length === 0 && <Typography style={{ padding: 16 }}>Sem tasks.</Typography>}
					{tree.map(task => (
						<Box key={task.path} px={2} py={1}>
							<Typography variant="subtitle2" style={{ color: '#357a38' }}>{task.name}</Typography>
							{task.sections.map(section => (
								<Box key={section.key} pl={1}>
									<Typography variant="caption" style={{ color: '#8fa9ff' }}>{section.label}</Typography>
									<List dense disablePadding>
										{section.triggers.map(item => (
											<ListItem button key={item.path} selected={trigger && trigger.path === item.path}
												onClick={() => setTrigger(item)} style={{ opacity: item.active ? 1 : 0.5 }}>
												<ListItemText primary={item.name} secondary={`${item.events} evento(s)`} />
											</ListItem>
										))}
									</List>
								</Box>
							))}
						</Box>
					))}
					{dependencies.length > 0 && (
						<Box px={2} py={1} data-testid="ctrl-version-dependencies">
							<Typography variant="subtitle2">Dependências</Typography>
							{dependencies.map((dep, index) => (
								<Typography variant="body2" key={index}>{`${dep.dev} • ${dep.project} • ${dep.taskName}`}</Typography>
							))}
						</Box>
					)}
				</Box>
				<Box flex={1}>
					{trigger ? (
						<>
							<Typography variant="caption" style={{ padding: 8, display: 'block' }}><code>{trigger.path}</code></Typography>
							<AceEditor name="ctrl-version-action" mode="text" theme={theme} value={trigger.action}
								readOnly width="100%" height="calc(100% - 32px)" tabSize={DRAFT_TAB_SIZE}
								onLoad={(editor) => applyDraftMode(editor, false)}
								setOptions={{ showPrintMargin: false, useWorker: false }} />
						</>
					) : (
						macro && <Typography style={{ padding: 16 }}>Escolha um trigger para ver o código.</Typography>
					)}
				</Box>
			</Box>
			<CompareDialog open={comparison !== undefined} comparison={comparison} onClose={() => setComparison(undefined)} />
			{notice && <Typography color="error" style={{ position: 'fixed', bottom: 16, left: 16 }}>{notice}</Typography>}
		</Dialog>
	);
}
