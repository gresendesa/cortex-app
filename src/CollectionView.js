import React, { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import {
	Box, Button, Chip, IconButton, List, ListItem, ListItemSecondaryAction, ListItemText, Snackbar, Tooltip, Typography,
} from '@material-ui/core';
import MuiAlert from '@material-ui/lab/Alert';
import AddIcon from '@material-ui/icons/Add';
import ArrowBackIcon from '@material-ui/icons/ArrowBack';
import ArrowUpwardIcon from '@material-ui/icons/ArrowUpward';
import LinkOffIcon from '@material-ui/icons/LinkOff';
import {
	collectionClient, isStaleConflict, kindLabel, moveItemUpIds, openAction, targetKey, templateInfoArgs,
} from './collectionClient';
import { errorMessage } from './libraryClient';
import { STALE_MESSAGE } from './Collections';
import ElementPicker from './uis/ElementPicker';
import TemplateInfoDialog from './uis/TemplateInfoDialog';
import BuildPanel from './uis/BuildPanel';
import { editorThemer } from './uis/utils';

export function addedMessage(added, requested) {
	const skipped = requested - added;
	const base = `${added} element${added === 1 ? '' : 's'} added`;
	return skipped > 0 ? `${base}, ${skipped} already in the collection` : base;
}

// Picker keys of what is already linked (by id and by import path).
export function presentKeys(items) {
	const keys = new Set();
	(items || []).forEach((item) => {
		if (item.status !== 'available') return;
		if (item.project_id !== undefined) keys.add(targetKey({ project_id: item.project_id }));
		if (item.template_id !== undefined) keys.add(targetKey({ template_id: item.template_id }));
		if (item.import_path) keys.add(targetKey({ import_path: item.import_path }));
	});
	return keys;
}

// B-037: /collections/:id — the elements of one collection.
export default function CollectionView({
	collectionId, libraryRequest, getPublicTemplates, getTemplateInfo, editorMode, navigate,
}) {
	const client = useMemo(() => collectionClient(libraryRequest), [libraryRequest]);
	const [collection, setCollection] = useState(null);
	const [missing, setMissing] = useState(false);
	const [picking, setPicking] = useState(false);
	const [alert, setAlert] = useState({ open: false });
	const [info, setInfo] = useState({ open: false, template: {} });
	const [code, setCode] = useState(false);

	const notify = (severity, message) => setAlert({ open: true, severity, message });

	const load = useCallback(() => client.get(collectionId).then(
		(response) => { setCollection(response.collection); setMissing(false); },
		(error) => {
			if (error && error.status === 404) setMissing(true);
			else notify('error', errorMessage(error));
		},
	), [client, collectionId]);

	useEffect(() => { load(); }, [load]);

	useEffect(() => {
		if (collection) document.title = `Rocket · ${collection.name}`;
	}, [collection]);

	// Decision 4: a stale collection is reloaded, never overwritten.
	const fail = (error) => {
		if (isStaleConflict(error)) { notify('warning', STALE_MESSAGE); load(); }
		else notify('error', errorMessage(error));
		return false;
	};

	const add = (targets) => client.addItems(collection, targets).then(
		(response) => {
			setCollection(response.collection);
			notify('success', addedMessage(response.added || 0, targets.length));
			return true;
		},
		(error) => {
			fail(error);
			// item_not_found / limit_exceeded keep the picker open to fix the selection.
			return isStaleConflict(error);
		},
	);

	const unlink = (item) => client.removeItems(collection, [item.item_id]).then(
		(response) => setCollection(response.collection),
		fail,
	);

	const moveUp = (item) => {
		const ids = moveItemUpIds(collection.items, item.item_id);
		if (!ids) return;
		client.reorderItems(collection, ids).then((response) => setCollection(response.collection), fail);
	};

	const open = (item) => {
		const action = openAction(item);
		if (action.type === 'route') { navigate(action.path); return; }
		if (action.type !== 'read') return;
		const args = templateInfoArgs(action.importPath);
		if (!args) return;
		getTemplateInfo({
			...args,
			success: (message) => setInfo({ open: true, template: message.detail || {} }),
			error: (message) => notify('error', errorMessage(message)),
		});
	};

	if (missing) {
		return (
			<Fragment>
				<Typography variant="h6" data-testid="collection-missing" style={{ marginTop: '2rem', textAlign: 'center', color: '#888' }}>
					Collection not found.
				</Typography>
				<div style={{ textAlign: 'center' }}>
					<Button onClick={() => navigate('/collections')}>Back to collections</Button>
				</div>
			</Fragment>
		);
	}

	const items = collection ? collection.items : [];
	return (
		<Box color="text.primary" data-testid="collection-page">
			<Typography variant="h5" style={{ marginTop: '1.5rem' }}>
				<IconButton aria-label="back-to-collections" onClick={() => navigate('/collections')}>
					<ArrowBackIcon />
				</IconButton>
				{collection ? collection.name : ''}
				{collection && (
					<Tooltip title="Add projects and templates">
						<IconButton aria-label="add-elements" onClick={() => setPicking(true)}>
							<AddIcon />
						</IconButton>
					</Tooltip>
				)}
			</Typography>
			{collection && collection.description && (
				<Typography variant="body2" style={{ color: '#888' }}>{collection.description}</Typography>
			)}
			{collection && items.length === 0 && (
				<Typography variant="body2" style={{ color: '#888', marginTop: '1rem' }}>
					This collection is empty. Use + to add projects and templates.
				</Typography>
			)}

			<List data-testid="collection-items">
				{items.map((item, index) => {
					const unavailable = item.status !== 'available';
					return (
						<ListItem key={item.item_id} button={!unavailable} onClick={unavailable ? undefined : () => open(item)}
							style={{ paddingRight: unavailable ? 64 : (item.read_only ? 210 : 120) }}
							data-testid={`item-${item.item_id}`}>
							<ListItemText
								primary={unavailable ? 'Unavailable' : item.name}
								secondary={unavailable
									? 'You can no longer open this element.'
									: `${kindLabel(item)} · ${item.kind === 'template' ? `${item.owner}.${item.library}` : item.owner}`} />
							<ListItemSecondaryAction>
								{!unavailable && item.read_only && <Chip size="small" label="read only" style={{ marginRight: 4 }} />}
								{!unavailable && (
									<IconButton aria-label={`move-up-${item.item_id}`} disabled={index === 0} onClick={() => moveUp(item)}>
										<ArrowUpwardIcon fontSize="small" />
									</IconButton>
								)}
								<Tooltip title="Remove from collection">
									<IconButton edge="end" aria-label={`unlink-${item.item_id}`} onClick={() => unlink(item)}>
										<LinkOffIcon fontSize="small" />
									</IconButton>
								</Tooltip>
							</ListItemSecondaryAction>
						</ListItem>
					);
				})}
			</List>

			<ElementPicker open={picking} onClose={() => setPicking(false)} onAdd={add} present={presentKeys(items)}
				libraryRequest={libraryRequest} getPublicTemplates={getPublicTemplates} />
			<TemplateInfoDialog open={info.open} setOpen={(value) => setInfo((i) => ({ ...i, open: value }))}
				template={info.template} showCodeHandler={() => setCode(true)} />
			<BuildPanel editorMode={editorMode} open={code} setOpen={setCode} code={info.template.code}
				theme={editorThemer().loadTheme('template')}
				projectName={`${info.template.dev} • ${info.template.library} • ${info.template.name}`} />
			<Snackbar open={!!alert.open} autoHideDuration={4000} onClose={() => setAlert({ ...alert, open: false })}>
				<MuiAlert elevation={6} variant="filled" severity={alert.severity || 'info'}>{alert.message}</MuiAlert>
			</Snackbar>
		</Box>
	);
}
