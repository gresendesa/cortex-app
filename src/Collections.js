import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
	Box, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, IconButton, List, ListItem,
	ListItemSecondaryAction, ListItemText, Snackbar, TextField, Tooltip, Typography,
} from '@material-ui/core';
import MuiAlert from '@material-ui/lab/Alert';
import AddIcon from '@material-ui/icons/Add';
import ArrowUpwardIcon from '@material-ui/icons/ArrowUpward';
import DeleteIcon from '@material-ui/icons/Delete';
import EditIcon from '@material-ui/icons/Edit';
import { collectionClient, isStaleConflict } from './collectionClient';
import { errorMessage, moveUpIds, removeById, replaceById, sortByIds } from './libraryClient';

// Three 48 px icon buttons on the right of each row.
const ACTIONS_WIDTH = 160;

export const STALE_MESSAGE = 'This collection changed somewhere else. The page was reloaded.';

// Create and rename share the dialog. `collection` null = create.
export function CollectionFormDialog({ open, collection, onClose, onSave }) {
	const [name, setName] = useState('');
	const [description, setDescription] = useState('');
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (!open) return;
		setName(collection ? collection.name : '');
		setDescription(collection ? collection.description || '' : '');
		setBusy(false);
	}, [open, collection]);

	const save = () => {
		if (!name.trim() || busy) return;
		setBusy(true);
		Promise.resolve(onSave({ name: name.trim(), description })).then((ok) => {
			setBusy(false);
			if (ok) onClose();
		});
	};

	return (
		<Dialog open={open} onClose={onClose} aria-labelledby="collection-form-title">
			<DialogTitle id="collection-form-title">{collection ? 'Edit collection' : 'Create collection'}</DialogTitle>
			<DialogContent>
				<DialogContentText>
					A collection groups your projects and templates. It never changes who can open them.
				</DialogContentText>
				<TextField autoFocus margin="dense" label="Collection name" value={name} fullWidth
					inputProps={{ 'data-testid': 'collection-name' }}
					onChange={(e) => setName(e.target.value)}
					onKeyPress={(e) => { if (e.key === 'Enter') save(); }} />
				<TextField margin="dense" label="Description" value={description} fullWidth multiline
					inputProps={{ 'data-testid': 'collection-description' }}
					onChange={(e) => setDescription(e.target.value)} />
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose} color="primary">Cancel</Button>
				<Button onClick={save} color="primary" disabled={!name.trim() || busy}>
					{collection ? 'Save' : 'Create'}
				</Button>
			</DialogActions>
		</Dialog>
	);
}

export function CollectionDeleteDialog({ collection, onClose, onConfirm }) {
	const [busy, setBusy] = useState(false);
	useEffect(() => { setBusy(false); }, [collection]);
	const confirm = () => {
		setBusy(true);
		Promise.resolve(onConfirm()).then(() => setBusy(false));
	};
	return (
		<Dialog open={!!collection} onClose={onClose} aria-labelledby="collection-delete-title">
			<DialogTitle id="collection-delete-title">Delete collection{collection ? ` "${collection.name}"` : ''}?</DialogTitle>
			<DialogContent>
				<DialogContentText data-testid="collection-delete-text">
					Only the grouping is removed. The projects and templates in it are not deleted
					and stay where they are.
				</DialogContentText>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose} color="primary">Cancel</Button>
				<Button onClick={confirm} color="secondary" disabled={busy}>Delete collection</Button>
			</DialogActions>
		</Dialog>
	);
}

// B-037: /collections — the user's collections (create, rename, reorder, delete).
export default function Collections({ libraryRequest, navigate }) {
	const client = useMemo(() => collectionClient(libraryRequest), [libraryRequest]);
	const [collections, setCollections] = useState(null);
	const [form, setForm] = useState({ open: false, collection: null });
	const [deleting, setDeleting] = useState(null);
	const [alert, setAlert] = useState({ open: false });

	const showError = (error) => setAlert({ open: true, severity: 'error', message: errorMessage(error) });

	const load = useCallback(() => client.list().then(
		(response) => setCollections(response.collections),
		(error) => { setCollections((current) => current || []); showError(error); },
	), [client]);

	useEffect(() => { load(); }, [load]);

	// Decision 4: a stale view is reloaded, never overwritten.
	const fail = (error) => {
		if (isStaleConflict(error) || (error && error.status === 404)) {
			setAlert({ open: true, severity: 'warning', message: STALE_MESSAGE });
			load();
		} else {
			showError(error);
		}
		return false;
	};

	const save = ({ name, description }) => {
		const { collection } = form;
		const request = collection
			? client.update(collection, { name, description })
			: client.create({ name, description });
		return request.then((response) => {
			setCollections((list) => (collection
				? replaceById(list, response.collection)
				: [...list, response.collection]));
			return true;
		}, (error) => {
			fail(error);
			// A stale rename closes the dialog; a name taken keeps it open to fix.
			return isStaleConflict(error);
		});
	};

	const moveUp = (collection) => {
		const ids = moveUpIds(collections, collection.id);
		if (!ids) return;
		client.reorderCollections(ids).then(
			() => setCollections((list) => sortByIds(list, ids)),
			fail,
		);
	};

	const remove = () => client.remove(deleting).then(
		() => { setCollections((list) => removeById(list, deleting.id)); setDeleting(null); },
		(error) => { setDeleting(null); fail(error); },
	);

	return (
		<Box color="text.primary" data-testid="collections-page">
			<Typography variant="h5" style={{ marginTop: '1.5rem' }}>
				My Collections
				<Tooltip title="Create collection">
					<IconButton aria-label="create-collection" onClick={() => setForm({ open: true, collection: null })}>
						<AddIcon />
					</IconButton>
				</Tooltip>
			</Typography>

			{collections && collections.length === 0 && (
				<Typography variant="body2" style={{ color: '#888', marginTop: '1rem' }}>
					No collections yet. Create one to group projects and templates you edit together.
				</Typography>
			)}

			<List data-testid="collection-list">
				{(collections || []).map((collection, index) => (
					<ListItem key={collection.id} button style={{ paddingRight: ACTIONS_WIDTH }}
						onClick={() => navigate(`/collections/${collection.id}`)}>
						<ListItemText primary={collection.name}
							secondary={`${collection.item_count} element${collection.item_count === 1 ? '' : 's'}${collection.description ? ` · ${collection.description}` : ''}`} />
						<ListItemSecondaryAction>
							<IconButton aria-label={`move-up-${collection.name}`} disabled={index === 0} onClick={() => moveUp(collection)}>
								<ArrowUpwardIcon fontSize="small" />
							</IconButton>
							<IconButton aria-label={`edit-${collection.name}`} onClick={() => setForm({ open: true, collection })}>
								<EditIcon fontSize="small" />
							</IconButton>
							<IconButton edge="end" aria-label={`delete-${collection.name}`} onClick={() => setDeleting(collection)}>
								<DeleteIcon fontSize="small" />
							</IconButton>
						</ListItemSecondaryAction>
					</ListItem>
				))}
			</List>

			<CollectionFormDialog open={form.open} collection={form.collection}
				onClose={() => setForm({ open: false, collection: null })} onSave={save} />
			<CollectionDeleteDialog collection={deleting} onClose={() => setDeleting(null)} onConfirm={remove} />
			<Snackbar open={!!alert.open} autoHideDuration={4000} onClose={() => setAlert({ ...alert, open: false })}>
				<MuiAlert elevation={6} variant="filled" severity={alert.severity || 'info'}>{alert.message}</MuiAlert>
			</Snackbar>
		</Box>
	);
}
