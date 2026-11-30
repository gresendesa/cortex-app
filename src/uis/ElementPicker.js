import React, { useEffect, useMemo, useState } from 'react';
import {
	Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItem, ListItemIcon, ListItemText,
	ListSubheader, Tab, Tabs, TextField, Typography,
} from '@material-ui/core';
import { libraryClient, errorMessage } from '../libraryClient';
import { kindLabel, targetKey } from '../collectionClient';

const PAGE_SIZE = 10;

function projectKind(project) {
	if (project.genjin) return 'genjin';
	return project.macro && project.macro.protocol === 'CTRL' ? 'structured' : 'flat';
}

const PresentContext = React.createContext(new Set());

function Row({ target, primary, secondary, selected, toggle }) {
	const key = targetKey(target);
	const present = React.useContext(PresentContext).has(key);
	const checked = present || selected.has(key);
	return (
		<ListItem button dense disabled={present} onClick={present ? undefined : () => toggle(target, primary)}>
			<ListItemIcon>
				<Checkbox edge="start" checked={checked} disabled={present} tabIndex={-1} disableRipple
					inputProps={{ 'aria-label': `pick-${key}` }} />
			</ListItemIcon>
			<ListItemText primary={primary} secondary={present ? `${secondary} · already in the collection` : secondary} />
		</ListItem>
	);
}

// Own and shared projects: the paginated search of /cortex/projects (by name or owner).
function ProjectsTab({ libraryRequest, selected, toggle }) {
	const [query, setQuery] = useState('');
	const [search, setSearch] = useState({ q: '', page: 1 });
	const [result, setResult] = useState({ projects: [], pagination: null, error: null });

	useEffect(() => {
		const params = new URLSearchParams({ page: search.page, page_size: PAGE_SIZE });
		if (search.q) params.set('q', search.q);
		libraryRequest({
			method: 'get', path: `/projects?${params.toString()}`,
			success: (r) => setResult({ projects: r.projects || [], pagination: r.pagination || null, error: null }),
			error: (e) => setResult({ projects: [], pagination: null, error: errorMessage(e) }),
		});
	}, [libraryRequest, search]);

	const pagination = result.pagination;
	return (
		<div>
			<TextField fullWidth margin="dense" label="Search by name or owner" value={query}
				inputProps={{ 'data-testid': 'picker-project-search' }}
				onChange={(e) => setQuery(e.target.value)}
				onKeyPress={(e) => { if (e.key === 'Enter') setSearch({ q: query.trim(), page: 1 }); }} />
			{result.error && <Typography color="error" variant="body2">{result.error}</Typography>}
			<List dense>
				{result.projects.map((p) => (
					<Row key={p.id} target={{ project_id: p.id }} selected={selected} toggle={toggle}
						primary={p.macro && p.macro.name}
						secondary={`${kindLabel({ kind: 'project', project_kind: projectKind(p) })} · ${p.dev}`} />
				))}
			</List>
			{pagination && pagination.total_pages > 1 && (
				<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
					<Button size="small" disabled={!pagination.has_previous}
						onClick={() => setSearch((s) => ({ ...s, page: s.page - 1 }))}>Previous</Button>
					<Typography variant="caption">{pagination.page} / {pagination.total_pages}</Typography>
					<Button size="small" disabled={!pagination.has_next}
						onClick={() => setSearch((s) => ({ ...s, page: s.page + 1 }))}>Next</Button>
				</div>
			)}
		</div>
	);
}

function LibrariesTab({ libraryRequest, selected, toggle }) {
	const [state, setState] = useState({ libraries: null, error: null });
	useEffect(() => {
		libraryClient(libraryRequest).list().then(
			(r) => setState({ libraries: r.libraries || [], error: null }),
			(e) => setState({ libraries: [], error: errorMessage(e) }),
		);
	}, [libraryRequest]);
	if (state.error) return <Typography color="error" variant="body2">{state.error}</Typography>;
	if (state.libraries && !state.libraries.some(l => (l.templates || []).length)) {
		return <Typography variant="body2" style={{ color: '#888' }}>No templates in your libraries.</Typography>;
	}
	return (
		<List dense>
			{(state.libraries || []).filter(l => (l.templates || []).length).map((library) => (
				<li key={library.id}>
					<ul style={{ padding: 0 }}>
						<ListSubheader disableSticky>{library.name}</ListSubheader>
						{library.templates.map((t) => (
							<Row key={t.id} target={{ template_id: t.id }} selected={selected} toggle={toggle}
								primary={t.name} secondary={`Template · ${library.name}`} />
						))}
					</ul>
				</li>
			))}
		</List>
	);
}

// Public projects and templates of every dev (/cortex/templates/public), added by import_path.
function PublicTab({ getPublicTemplates, selected, toggle }) {
	const [devs, setDevs] = useState(null);
	const [error, setError] = useState(null);
	const [filter, setFilter] = useState('');
	useEffect(() => {
		getPublicTemplates({
			success: (r) => setDevs(r.templates || []),
			error: (e) => { setDevs([]); setError(errorMessage(e)); },
		});
	}, [getPublicTemplates]);
	const shown = (devs || []).filter(d => !filter.trim() || d.devname.toLowerCase().includes(filter.trim().toLowerCase()));
	return (
		<div>
			<TextField fullWidth margin="dense" label="Filter by dev" value={filter}
				inputProps={{ 'data-testid': 'picker-public-filter' }}
				onChange={(e) => setFilter(e.target.value)} />
			{error && <Typography color="error" variant="body2">{error}</Typography>}
			<List dense>
				{shown.map((dev) => (
					<li key={dev.devname}>
						<ul style={{ padding: 0 }}>
							<ListSubheader disableSticky>{dev.devname}</ListSubheader>
							{(dev.projects || []).map((p) => {
								const path = `${dev.devname}.@.${p.name}`;
								return <Row key={path} target={{ import_path: path }} selected={selected} toggle={toggle}
									primary={p.name} secondary={`Public project · ${path}`} />;
							})}
							{(dev.libraries || []).map((lib) => (lib.templates || []).map((name) => {
								const path = `${dev.devname}.${lib.name}.${name}`;
								return <Row key={path} target={{ import_path: path }} selected={selected} toggle={toggle}
									primary={name} secondary={`Public template · ${path}`} />;
							}))}
						</ul>
					</li>
				))}
			</List>
		</div>
	);
}

// B-037 decision 5: three tabs, multiple selection, one items_add call.
export default function ElementPicker({ open, onClose, onAdd, libraryRequest, getPublicTemplates, present = new Set() }) {
	const [tab, setTab] = useState(0);
	const [selected, setSelected] = useState(new Map());
	const [busy, setBusy] = useState(false);

	useEffect(() => { if (open) { setSelected(new Map()); setBusy(false); } }, [open]);

	const toggle = (target) => setSelected((current) => {
		const next = new Map(current);
		const key = targetKey(target);
		if (next.has(key)) next.delete(key); else next.set(key, target);
		return next;
	});

	const targets = useMemo(() => Array.from(selected.values()), [selected]);

	const add = () => {
		setBusy(true);
		Promise.resolve(onAdd(targets)).then((ok) => { setBusy(false); if (ok) onClose(); });
	};

	return (
		<Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth aria-labelledby="element-picker-title">
			<DialogTitle id="element-picker-title">Add to collection</DialogTitle>
			<Tabs value={tab} onChange={(_, value) => setTab(value)} variant="fullWidth" indicatorColor="primary">
				<Tab label="My projects" />
				<Tab label="My libraries" />
				<Tab label="Public" />
			</Tabs>
			<PresentContext.Provider value={present}>
			<DialogContent dividers style={{ minHeight: 320 }}>
				{open && tab === 0 && <ProjectsTab libraryRequest={libraryRequest} selected={selected} toggle={toggle} />}
				{open && tab === 1 && <LibrariesTab libraryRequest={libraryRequest} selected={selected} toggle={toggle} />}
				{open && tab === 2 && <PublicTab getPublicTemplates={getPublicTemplates} selected={selected} toggle={toggle} />}
			</DialogContent>
			</PresentContext.Provider>
			<DialogActions>
				<Typography variant="caption" style={{ flex: 1, paddingLeft: 8 }} data-testid="picker-count">
					{targets.length} selected
				</Typography>
				<Button onClick={onClose} color="primary">Cancel</Button>
				<Button onClick={add} color="primary" disabled={!targets.length || busy}>Add</Button>
			</DialogActions>
		</Dialog>
	);
}
