import React, { useEffect, useMemo, useState } from 'react';
import LinearProgress from '@material-ui/core/LinearProgress';
import Snackbar from '@material-ui/core/Snackbar';
import Typography from '@material-ui/core/Typography';
import MuiAlert from '@material-ui/lab/Alert';
import TemplateEditor from './uis/TemplateEditor';
import SaveConflictDialog from './uis/SaveConflictDialog';
import { errorMessage, libraryClient } from './libraryClient';
import { REVISION_CONFLICT, REVISION_REQUIRED } from './saveConflict';

function isTemplateConflict(error) {
	return !!error && (error.status === REVISION_CONFLICT || error.status === REVISION_REQUIRED) && !!error.data
		&& (error.data.code === 'revision_conflict' || error.data.code === 'revision_required');
}

// B-038: one own template editor inside a box (a tab of B-039). It loads the
// template with its revision, saves only that template and resolves its own
// save conflict (overwrite or reload this editor), like the Libraries page.
export default function EmbeddedTemplate({
	libraryId, libraryName = '', templateId, active = true, onClose, onDirtyChange,
	libraryRequest, getTemplateInfo, getDoc, getPublicTemplates, editorMode,
}) {
	const client = useMemo(() => libraryClient(libraryRequest), [libraryRequest]);
	const [loaded, setLoaded] = useState(null);
	const [failed, setFailed] = useState(null);
	const [mount, setMount] = useState(0);
	const [conflict, setConflict] = useState(null);
	const [busy, setBusy] = useState(false);
	const [alert, setAlert] = useState({ open: false });

	const showAlert = ({ message, severity }) => setAlert({ open: true, message, severity });

	const load = () => client.getTemplate(libraryId, templateId).then(
		(response) => { setLoaded(response.template); setMount((n) => n + 1); },
		(error) => setFailed(errorMessage(error)),
	);

	// eslint-disable-next-line react-hooks/exhaustive-deps
	useEffect(() => { load(); }, [libraryId, templateId]);

	const saveTemplate = (draft, _save, callback = () => {}) => {
		const next = { ...loaded, ...draft };
		client.saveTemplate(libraryId, next).then(
			(response) => { setLoaded(response.template); callback(true); },
			(error) => {
				if (isTemplateConflict(error)) {
					setConflict({ kind: 'template', status: error.status, data: error.data, name: next.name, draft: next, callback });
					callback(false, 'Not saved');
				} else {
					callback(false, errorMessage(error));
				}
			},
		);
	};

	const overwrite = () => {
		setBusy(true);
		return client.saveTemplate(libraryId, conflict.draft, { overwrite: conflict.data.current_revision }).then(
			(response) => { setLoaded(response.template); setConflict(null); setBusy(false); showAlert({ message: 'Saved', severity: 'success' }); },
			(error) => {
				setBusy(false);
				if (isTemplateConflict(error) && error.data.current_revision) setConflict({ ...conflict, data: error.data });
				else showAlert({ message: errorMessage(error), severity: 'error' });
			},
		);
	};

	const reload = () => { setConflict(null); return load(); };

	if (failed) return <Typography color="error" style={{ padding: 16 }}>{failed}</Typography>;
	if (!loaded) return <LinearProgress color="secondary" />;

	return (
		<div style={{ height: '100%' }}>
			<TemplateEditor key={mount} embedded active={active} onClose={onClose} onDirtyChange={onDirtyChange}
				open setOpen={() => {}}
				template={loaded} namespace={{ id: libraryId, name: libraryName }}
				saveTemplate={saveTemplate} showAlert={showAlert}
				editorMode={editorMode} getTemplateInfo={getTemplateInfo} getDoc={getDoc}
				getPublicTemplates={getPublicTemplates} />
			<SaveConflictDialog conflict={conflict} busy={busy} onOverwrite={overwrite} onReload={reload}
				onClose={() => setConflict(null)} />
			<Snackbar open={!!alert.open} autoHideDuration={4000} onClose={() => setAlert({ ...alert, open: false })}>
				<MuiAlert elevation={6} variant="filled" severity={alert.severity || 'info'}>{alert.message}</MuiAlert>
			</Snackbar>
		</div>
	);
}
