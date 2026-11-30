import React, { Fragment, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Prompt } from 'react-router-dom';
import { makeStyles } from '@material-ui/core/styles';
import Box from '@material-ui/core/Box';
import Button from '@material-ui/core/Button';
import Dialog from '@material-ui/core/Dialog';
import DialogActions from '@material-ui/core/DialogActions';
import DialogContent from '@material-ui/core/DialogContent';
import DialogTitle from '@material-ui/core/DialogTitle';
import IconButton from '@material-ui/core/IconButton';
import Snackbar from '@material-ui/core/Snackbar';
import Tooltip from '@material-ui/core/Tooltip';
import Typography from '@material-ui/core/Typography';
import MuiAlert from '@material-ui/lab/Alert';
import AddIcon from '@material-ui/icons/Add';
import CloseIcon from '@material-ui/icons/Close';
import { collectionClient, isStaleConflict, moveItemUpIds, targetKey } from './collectionClient';
import { errorMessage } from './libraryClient';
import { STALE_MESSAGE } from './Collections';
import { DataContext } from './contexts/DataContext';
import EmbeddedProject from './EmbeddedProject';
import EmbeddedTemplate from './EmbeddedTemplate';
import ReadOnlyElement from './ReadOnlyElement';
import ElementPicker from './uis/ElementPicker';
import CollectionSidebar, { ItemIcon } from './uis/CollectionSidebar';
import {
	LEAVE_MESSAGE, closeTab, itemOfTab, moveItemIds, openTab, restoreTabs, saveTabs, tabForItem, tabForProjectId, targetOfTab,
} from './workspace';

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

const useStyles = makeStyles((theme) => ({
	// Outside a Paper the body sets no text colour (SPR-2026-17 fix): set it here.
	root: { display: 'flex', overflow: 'hidden', color: theme.palette.text.primary },
	tabBar: {
		display: 'flex',
		height: 35,
		flexShrink: 0,
		overflowX: 'auto',
		overflowY: 'hidden',
		backgroundColor: theme.palette.background.paper,
		borderBottom: `1px solid ${theme.palette.divider}`,
	},
	tab: {
		display: 'flex',
		alignItems: 'center',
		padding: '0 4px 0 10px',
		fontSize: 13,
		cursor: 'pointer',
		whiteSpace: 'nowrap',
		maxWidth: 240,
		borderRight: `1px solid ${theme.palette.divider}`,
		opacity: 0.7,
		userSelect: 'none',
		'&:hover $close': { visibility: 'visible' },
	},
	tabActive: { opacity: 1, backgroundColor: theme.palette.background.default, boxShadow: `inset 0 1px 0 ${theme.palette.secondary.main}` },
	tabName: { overflow: 'hidden', textOverflow: 'ellipsis' },
	outside: { fontStyle: 'italic' },
	icon: { fontSize: 15, marginRight: 6, flexShrink: 0 },
	close: { visibility: 'hidden', padding: 2, marginLeft: 4 },
	closeActive: { visibility: 'visible' },
	dot: { width: 18, textAlign: 'center', marginLeft: 4, fontSize: 14, lineHeight: '18px' },
	panels: { flex: 1, position: 'relative', minHeight: 0, minWidth: 0 },
	empty: { padding: 32, textAlign: 'center', opacity: 0.6 },
}));

// Decision 9: hidden tabs stay mounted. `visibility: hidden` (never `display: none`)
// keeps the size Ace measured, so an editor comes back with the right size.
const panelStyle = (visible) => ({
	position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden',
	visibility: visible ? 'visible' : 'hidden', zIndex: visible ? 1 : 0,
});

// Height below the menu: the workspace fills the rest of the window.
function useFillHeight(ref) {
	const [height, setHeight] = useState(null);
	useLayoutEffect(() => {
		const measure = () => {
			if (!ref.current) return;
			const top = ref.current.getBoundingClientRect().top + window.pageYOffset;
			setHeight(Math.max(320, window.innerHeight - top));
		};
		measure();
		window.addEventListener('resize', measure);
		return () => window.removeEventListener('resize', measure);
	}, [ref]);
	return height;
}

// B-039: /collections/:id — the collection as a workspace, like VS Code: the
// elements in a sidebar and each one open in a tab with its own editor.
export default function CollectionWorkspace({
	collectionId, libraryRequest, getPublicTemplates, getTemplateInfo, getDoc, editorMode, navigate,
}) {
	const classes = useStyles();
	const context = useContext(DataContext);
	const client = useMemo(() => collectionClient(libraryRequest), [libraryRequest]);
	const rootRef = useRef(null);
	const height = useFillHeight(rootRef);

	const [collection, setCollection] = useState(null);
	const [missing, setMissing] = useState(false);
	const [picking, setPicking] = useState(false);
	const [collapsed, setCollapsed] = useState(false);
	const [alert, setAlert] = useState({ open: false });
	const [tabs, setTabs] = useState([]);
	const [active, setActive] = useState(null);
	const [dirty, setDirtyMap] = useState({});
	const [confirm, setConfirm] = useState(null); // key of the tab waiting to be closed
	const [unlinking, setUnlinking] = useState(null); // element waiting for "Remove from collection"
	const restored = useRef(false);

	const notify = (severity, message) => setAlert({ open: true, severity, message });
	const items = useMemo(() => (collection ? collection.items : []), [collection]);

	const load = useCallback(() => client.get(collectionId).then(
		(response) => { setCollection(response.collection); setMissing(false); },
		(error) => {
			if (error && error.status === 404) setMissing(true);
			else notify('error', errorMessage(error));
		},
	), [client, collectionId]);

	useEffect(() => { load(); }, [load]);

	// Decision 11: restore once, after the first load; then remember every change.
	useEffect(() => {
		if (!collection || restored.current) return;
		restored.current = true;
		const saved = restoreTabs(collectionId, collection.items);
		setTabs(saved.tabs);
		setActive(saved.active);
	}, [collection, collectionId]);

	useEffect(() => {
		if (restored.current) saveTabs(collectionId, tabs, active);
	}, [collectionId, tabs, active]);

	const anyDirty = tabs.some((tab) => dirty[tab.key]);

	// Decision 10: leaving the page with pending tabs asks first (router Prompt below and beforeunload).
	useEffect(() => {
		if (!anyDirty) return undefined;
		const warn = (event) => { event.preventDefault(); event.returnValue = LEAVE_MESSAGE; return LEAVE_MESSAGE; };
		window.addEventListener('beforeunload', warn);
		return () => window.removeEventListener('beforeunload', warn);
	}, [anyDirty]);

	const tabTitle = (tab) => {
		const item = itemOfTab(items, tab.key);
		if (tab.kind === 'project') {
			const project = context && context.getOpenProject ? context.getOpenProject(tab.projectId) : null;
			if (project && project.macro && project.macro.name) return project.macro.name;
		}
		if (item) return item.name;
		// Unlinked meanwhile: the tab keeps the name it was opened with.
		if (tab.name) return tab.name;
		return tab.kind === 'project' ? `Project ${tab.projectId}` : (tab.importPath || 'Template');
	};

	const activeTab = tabs.find((tab) => tab.key === active) || null;
	const activeTitle = activeTab ? tabTitle(activeTab) : null;
	useEffect(() => {
		if (!collection) return;
		document.title = activeTitle ? `Rocket · ${activeTitle}` : `Rocket · ${collection.name}`;
	}, [collection, activeTitle]);

	// Ace shortcuts (Ctrl+S, Ctrl+K...) belong to the focused Ace: a tab brought to
	// front gives its editor the focus, so they work without clicking it first.
	const panelsRef = useRef(null);
	useEffect(() => {
		if (!active || !panelsRef.current) return undefined;
		const timer = window.setTimeout(() => {
			const panel = Array.from(panelsRef.current ? panelsRef.current.children : [])
				.find((node) => node.getAttribute('data-panel') === active);
			const input = panel && panel.querySelector('textarea.ace_text-input');
			if (input && !input.readOnly) input.focus();
		}, 0);
		return () => window.clearTimeout(timer);
	}, [active]);

	const setDirty = useCallback((key, value) => {
		setDirtyMap((map) => (!!map[key] === !!value ? map : { ...map, [key]: !!value }));
	}, []);

	const show = (tab) => {
		setTabs((current) => openTab(current, tab));
		setActive(tab.key);
	};

	const openItem = (item) => {
		const tab = tabForItem(item);
		if (tab) show(tab);
	};

	const reallyClose = (key) => {
		const next = closeTab(tabs, key, active);
		setTabs(next.tabs);
		setActive(next.active);
		setDirtyMap((map) => { const rest = { ...map }; delete rest[key]; return rest; });
	};

	const requestClose = (key) => {
		if (dirty[key]) setConfirm(key);
		else reallyClose(key);
	};

	// Decision 4 of SPR-2026-17 / 7: a stale collection is reloaded, never overwritten.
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

	const reorder = (ids) => {
		if (!ids) return;
		// Shown at once; a conflict reloads the collection from the server.
		const byId = new Map(items.map((item) => [item.item_id, item]));
		const previous = collection;
		setCollection({ ...collection, items: ids.map((id) => byId.get(id)) });
		client.reorderItems(previous, ids).then((response) => setCollection(response.collection), (error) => {
			setCollection(previous);
			fail(error);
		});
	};

	if (missing) {
		return (
			<Box color="text.primary">
				<Typography variant="h6" data-testid="collection-missing" style={{ marginTop: '2rem', textAlign: 'center', color: '#888' }}>
					Collection not found.
				</Typography>
				<div style={{ textAlign: 'center' }}>
					<Button onClick={() => navigate('/collections')}>Back to collections</Button>
				</div>
			</Box>
		);
	}

	const renderPanel = (tab) => {
		const visible = tab.key === active;
		const close = () => requestClose(tab.key);
		const onDirtyChange = (value) => setDirty(tab.key, value);
		let content = null;
		if (tab.kind === 'project') {
			content = (
				<EmbeddedProject projectId={tab.projectId} active={visible} onClose={close} editorMode={editorMode}
					onDirtyChange={onDirtyChange}
					onOpenProject={(copy) => show(tabForProjectId(copy.id))} />
			);
		} else if (tab.kind === 'template') {
			content = (
				<EmbeddedTemplate libraryId={tab.libraryId} libraryName={tab.libraryName} templateId={tab.templateId}
					active={visible} onClose={close} onDirtyChange={onDirtyChange}
					libraryRequest={libraryRequest} getTemplateInfo={getTemplateInfo} getDoc={getDoc}
					getPublicTemplates={getPublicTemplates} editorMode={editorMode} />
			);
		} else {
			content = <ReadOnlyElement importPath={tab.importPath} getTemplateInfo={getTemplateInfo} editorMode={editorMode} />;
		}
		return (
			<div key={tab.key} style={panelStyle(visible)} aria-hidden={!visible} data-testid={`panel-${tab.key}`} data-panel={tab.key}
				data-visible={visible ? 'true' : 'false'}>
				{content}
			</div>
		);
	};

	return (
		<div className={classes.root} data-testid="collection-page" ref={rootRef}
			style={{ height: height || '80vh' }}>
			<Prompt when={anyDirty} message={LEAVE_MESSAGE} />
			<CollectionSidebar collection={collection} activeKey={active} collapsed={collapsed}
				onToggle={() => setCollapsed((value) => !value)}
				onBack={() => navigate('/collections')}
				onAdd={() => setPicking(true)}
				onOpen={openItem}
				onUnlink={(item) => setUnlinking(item)}
				onMoveUp={(item) => reorder(moveItemUpIds(items, item.item_id))}
				onReorder={(from, to) => reorder(moveItemIds(items, from, to))} />

			<div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
				<div className={classes.tabBar} role="tablist" data-testid="tab-bar">
					{tabs.map((tab) => {
						const item = itemOfTab(items, tab.key);
						const outside = !item;
						const selected = tab.key === active;
						const pending = !!dirty[tab.key];
						const title = tabTitle(tab);
						return (
							<div key={tab.key} role="tab" aria-selected={selected} data-testid={`tab-${tab.key}`}
								className={[classes.tab, selected && classes.tabActive].filter(Boolean).join(' ')}
								title={outside ? `${title} · not in this collection` : title}
								onClick={() => setActive(tab.key)}
								onAuxClick={(event) => { if (event.button === 1) requestClose(tab.key); }}>
								{item ? <ItemIcon item={item} className={classes.icon} /> : null}
								<span className={[classes.tabName, outside && classes.outside].filter(Boolean).join(' ')}>{title}</span>
								{tab.kind === 'read' && <span style={{ fontSize: 11, opacity: 0.7, marginLeft: 6 }}>read only</span>}
								{outside && collection && (
									<Tooltip title="Add to collection">
										<IconButton size="small" style={{ padding: 2, marginLeft: 4 }} aria-label={`add-to-collection-${tab.key}`}
											onClick={(event) => { event.stopPropagation(); add([targetOfTab(tab)]); }}>
											<AddIcon style={{ fontSize: 14 }} />
										</IconButton>
									</Tooltip>
								)}
								{pending ? (
									<span className={classes.dot} data-testid={`dirty-${tab.key}`} title="Unsaved changes"
										onClick={(event) => { event.stopPropagation(); requestClose(tab.key); }}>●</span>
								) : (
									<IconButton size="small" aria-label={`close-${tab.key}`}
										className={[classes.close, selected && classes.closeActive].filter(Boolean).join(' ')}
										onClick={(event) => { event.stopPropagation(); requestClose(tab.key); }}>
										<CloseIcon style={{ fontSize: 14 }} />
									</IconButton>
								)}
							</div>
						);
					})}
				</div>
				<div className={classes.panels} ref={panelsRef}>
					{tabs.map(renderPanel)}
					{collection && tabs.length === 0 && (
						<div className={classes.empty} data-testid="no-tabs">
							<Typography variant="body2">
								{items.length ? 'Open an element from the sidebar.' : 'This collection is empty. Use + to add projects and templates.'}
							</Typography>
						</div>
					)}
				</div>
			</div>

			<ElementPicker open={picking} onClose={() => setPicking(false)} onAdd={add} present={presentKeys(items)}
				libraryRequest={libraryRequest} getPublicTemplates={getPublicTemplates} />

			{/* PO request (SPR-2026-18): removing an element from the collection asks first. */}
			<Dialog open={unlinking !== null} onClose={() => setUnlinking(null)} data-testid="confirm-unlink">
				{unlinking !== null && (
					<Fragment>
						<DialogTitle>Remove from collection?</DialogTitle>
						<DialogContent>
							<Typography variant="body2">
								{unlinking.status === 'available'
									? `"${unlinking.name}" leaves the collection "${collection ? collection.name : ''}". The ${unlinking.kind === 'template' ? 'template' : 'project'} itself is not deleted.`
									: 'This unavailable element leaves the collection.'}
							</Typography>
						</DialogContent>
						<DialogActions>
							<Button onClick={() => setUnlinking(null)}>Cancel</Button>
							<Button color="secondary" onClick={() => { const item = unlinking; setUnlinking(null); unlink(item); }}>
								Remove
							</Button>
						</DialogActions>
					</Fragment>
				)}
			</Dialog>

			<Dialog open={confirm !== null} onClose={() => setConfirm(null)} data-testid="confirm-close">
				{confirm !== null && (
					<Fragment>
						<DialogTitle>Close with unsaved changes?</DialogTitle>
						<DialogContent>
							<Typography variant="body2">
								{`"${tabTitle(tabs.find((tab) => tab.key === confirm) || { key: confirm })}" has changes that were not saved. Closing the tab discards them.`}
							</Typography>
						</DialogContent>
						<DialogActions>
							<Button onClick={() => setConfirm(null)}>Keep editing</Button>
							<Button color="secondary" onClick={() => { const key = confirm; setConfirm(null); reallyClose(key); }}>
								Discard and close
							</Button>
						</DialogActions>
					</Fragment>
				)}
			</Dialog>

			<Snackbar open={!!alert.open} autoHideDuration={4000} onClose={() => setAlert({ ...alert, open: false })}>
				<MuiAlert elevation={6} variant="filled" severity={alert.severity || 'info'}>{alert.message}</MuiAlert>
			</Snackbar>
		</div>
	);
}
