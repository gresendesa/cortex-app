import React, { useEffect, useState } from 'react';
import Button from '@material-ui/core/Button';
import Dialog from '@material-ui/core/Dialog';
import DialogActions from '@material-ui/core/DialogActions';
import DialogContent from '@material-ui/core/DialogContent';
import DialogContentText from '@material-ui/core/DialogContentText';
import DialogTitle from '@material-ui/core/DialogTitle';
import TextField from '@material-ui/core/TextField';

import { REVISION_REQUIRED, confirmationMatches, copyName, formatModifiedAt } from '../saveConflict';

// B-028: shown by DataContext for the flat, ctrl and Genjin editors when a save
// is refused because the project changed (409) or the editor is stale (428).
// B-029: also used by the template editor with conflict.kind === 'template'
// (conflict.name is the template name; there is no "save as" and no history).
export default function SaveConflictDialog({ conflict, busy=false, onOverwrite, onSaveAsNew, onReload, onClose, confirmDiscard=(m) => window.confirm(m) }) {

	const [typed, setTyped] = useState('');

	useEffect(() => { setTyped(''); }, [conflict]);

	if (!conflict) return null;

	const isTemplate = conflict.kind === 'template';
	const noun = isTemplate ? 'template' : 'project';
	const projectName = isTemplate ? conflict.name : (conflict.macro && conflict.macro.name);
	const reload = () => {
		if (confirmDiscard('Discard your unsaved changes and reload the latest version?')) onReload();
	};

	if (conflict.status === REVISION_REQUIRED) {
		return (
			<Dialog open onClose={onClose} aria-labelledby="save-conflict-title">
				<DialogTitle id="save-conflict-title">Reload required</DialogTitle>
				<DialogContent>
					<DialogContentText>
						This editor is out of date and cannot save safely. Nothing was saved
						{conflict.launch ? ' or launched' : ''}. Reload the page to continue.
					</DialogContentText>
				</DialogContent>
				<DialogActions>
					<Button onClick={onClose}>Keep editing</Button>
					<Button onClick={reload} color="primary" variant="contained">Reload</Button>
				</DialogActions>
			</Dialog>
		);
	}

	const canOverwrite = !busy && confirmationMatches(typed, projectName);
	const submitOverwrite = (e) => {
		if (e) e.preventDefault();
		if (canOverwrite) onOverwrite();
	};

	return (
		<Dialog open onClose={busy ? undefined : onClose} aria-labelledby="save-conflict-title">
			<DialogTitle id="save-conflict-title">This {noun} changed</DialogTitle>
			<DialogContent>
				<DialogContentText data-testid="save-conflict-message">
					Someone (another tab, a collaborator or an AI agent) saved a newer version
					on {formatModifiedAt(conflict.data && conflict.data.modified_at)}. Your changes were
					not saved{conflict.launch ? ' and nothing was launched' : ''}.
				</DialogContentText>
				<DialogContentText>
					To replace the newer version with yours, type <b>{projectName}</b>.{' '}
					{isTemplate
						? 'The replaced version is not kept anywhere.'
						: 'The replaced version is kept in the project history.'}
				</DialogContentText>
				<form onSubmit={submitOverwrite}>
					<TextField
						fullWidth
						autoFocus
						label={isTemplate ? 'Template name' : 'Project name'}
						value={typed}
						disabled={busy}
						onChange={(e) => setTyped(e.target.value)}
						inputProps={{ 'data-testid': 'save-conflict-confirmation' }}
					/>
				</form>
			</DialogContent>
			<DialogActions>
				<Button onClick={reload} disabled={busy}>Discard and reload</Button>
				{onSaveAsNew && <Button onClick={onSaveAsNew} disabled={busy} color="primary">Save as {copyName(projectName)}</Button>}
				<Button onClick={submitOverwrite} disabled={!canOverwrite} color="secondary" variant="contained">Overwrite</Button>
			</DialogActions>
		</Dialog>
	);
}
