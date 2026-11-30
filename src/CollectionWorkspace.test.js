// B-039 / SPR-2026-18 decision 12: the collection workspace. Flat, Genjin, CTRL
// and a public template open together, with the real DataContext and a fake
// Server: edit, switch and come back without losing state; a pending tab asks
// before closing; the public tab never saves.
import React from 'react';
import { act, fireEvent, render, screen, wait, within } from '@testing-library/react';

jest.mock('react-ace', () => {
	const React = require('react');
	const Ace = (props) => (
		<div data-testid={`ace-${props.name}`} data-ace="1">
			<textarea data-testid="code" className="ace_text-input" value={props.value || ''} readOnly={!!props.readOnly}
				onChange={(e) => props.onChange && props.onChange(e.target.value)} />
			{(props.commands || []).map(c => (
				<button key={c.name} data-testid={`key-${c.name}`} onClick={() => c.exec()}>{c.name}</button>
			))}
		</div>
	);
	return { __esModule: true, default: Ace };
});
jest.mock('./uis/BuildPanel', () => () => null);
jest.mock('./aceResolver', () => ({}));

const backend = { projects: {}, templates: {}, calls: [], nextId: 99 };
jest.mock('./server', () => class FakeServer {
	getMacro({ id, success }) {
		backend.calls.push({ op: 'get', id: Number(id) });
		success({ detail: 'ok', project: JSON.parse(JSON.stringify(backend.projects[id])) });
	}
	updateMacro({ id, macro, genjin, expectedRevision, overwriteRevision, success, error }) {
		backend.calls.push({ op: 'save', id: Number(id), expectedRevision });
		const p = backend.projects[id];
		if (!overwriteRevision && expectedRevision !== p.revision) {
			error('changed', { status: 409, data: { code: 'revision_conflict', current_revision: p.revision, detail: 'changed' } });
			return;
		}
		p.macro = macro; if (genjin !== null && genjin !== undefined) p.genjin = genjin;
		p.revision = `sha256:${id}-${backend.calls.length}`;
		success({ detail: 'ok', revision: p.revision });
	}
	createMacro({ macro, success }) {
		backend.calls.push({ op: 'create', name: macro.name });
		success({ detail: 'ok', pk: backend.nextId });
	}
	getBuild({ success }) { success({ build: '' }); }
	libraryRequest({ method, path, data, success, error }) {
		backend.calls.push({ op: 'library', method, path });
		let m = /^\/project\/(\d+)\/versions$/.exec(path);
		if (m) { success({ can_manage: true, draft: { revision: backend.projects[m[1]].revision, differs_from_default: false }, versions: [] }); return; }
		m = /^\/libraries\/(\d+)\/templates\/(\d+)$/.exec(path);
		if (m) {
			const t = backend.templates[m[2]];
			if (method === 'get') { success({ template: { ...t } }); return; }
			if (method === 'patch') {
				backend.calls.push({ op: 'template-save', id: Number(m[2]) });
				Object.assign(t, { name: data.name, code: data.code, description: data.description, revision: `sha256:t-${backend.calls.length}` });
				success({ template: { ...t } }); return;
			}
		}
		error({ status: 404, data: { code: 'not_found' }, message: 'not found' });
	}
	getMacros({ success }) { success({ projects: [], pagination: null }); }
});

const { MemoryRouter, Route, Switch } = require('react-router-dom');
const Server = require('./server');
const DataContextProvider = require('./contexts/DataContext').default;
const CollectionWorkspace = require('./CollectionWorkspace').default;
const { addedMessage } = require('./CollectionWorkspace');
const { STALE_MESSAGE } = require('./Collections');
const workspace = require('./workspace');
const { kindLabel, targetKey, templateInfoArgs } = require('./collectionClient');

const project = (id, name, code, genjin) => ({
	id, genjin, dev: 'federal', revision: `sha256:${id}-0`, collaborators: [],
	macro: { name, code, csid: name, description: '', type: 'Main', protocol: 'NONE', public: false },
});
const ctrlProject = () => ({
	id: 5, genjin: false, dev: 'federal', revision: 'sha256:5-0', collaborators: [],
	macro: { name: 'Ctrl', description: '', debug: false, production: true, 'inner-protocol': 'TASK', protocol: 'CTRL',
		csid: 'ctrl', type: 'Main', pname: 'ctrl', entrypoint: '', endpoint: '', unsafe: null, dependencies: [], tasks: [],
		verbose: true, disabled_tasks: [] },
});

const flat = { item_id: 1, kind: 'project', status: 'available', project_id: 7, name: 'Farm', owner: 'federal',
	project_kind: 'flat', read_only: false, import_path: 'federal.@.Farm' };
const genjin = { item_id: 2, kind: 'project', status: 'available', project_id: 8, name: 'Mine', owner: 'federal',
	project_kind: 'genjin', read_only: false, import_path: 'federal.@.Mine' };
const ctrl = { item_id: 3, kind: 'project', status: 'available', project_id: 5, name: 'Ctrl', owner: 'federal',
	project_kind: 'structured', read_only: false, import_path: 'federal.@.Ctrl' };
const ownTemplate = { item_id: 4, kind: 'template', status: 'available', template_id: 9, library_id: 4, library: 'kit',
	name: 'ores', owner: 'federal', read_only: false, import_path: 'federal.kit.ores' };
const publicTemplate = { item_id: 5, kind: 'template', status: 'available', template_id: 12, library_id: 8, library: 'taxon',
	name: 'more-taxon', owner: 'jeff', read_only: true, import_path: 'jeff.taxon.more-taxon' };
const gone = { item_id: 6, kind: 'project', status: 'unavailable' };
const copyItem = { item_id: 7, kind: 'project', status: 'available', project_id: 99, name: 'Farm-copy', owner: 'federal',
	project_kind: 'flat', read_only: false, import_path: 'federal.@.Farm-copy' };

const collection = (items, revision = 'sha256:r1') => ({ id: 7, name: 'miner', description: '', revision, items });

// Collection routes answer first; templates and versions go to the fake Server.
function fakeApi(routes) {
	const calls = [];
	const request = (args) => {
		const { method, path, data, success, error } = args;
		const key = Object.keys(routes).find(k => k === `${method} ${path}` || (k.endsWith('*') && `${method} ${path}`.startsWith(k.slice(0, -1))));
		if (!key) {
			if (path.startsWith('/collections')) { error({ status: 404, data: { code: 'not_found' }, message: 'not found' }); return; }
			new Server({}).libraryRequest(args);
			return;
		}
		calls.push({ method, path, data });
		const [ok, body] = routes[key](data, path);
		Promise.resolve().then(() => (ok ? success(body) : error(body)));
	};
	return { calls, request };
}

const publicInfo = () => jest.fn(({ success }) => success({
	detail: { name: 'more-taxon', library: 'jeff.taxon', dev: 'jeff', description: 'Public one', code: 'PUBLIC();' },
}));

function mount(api, { getTemplateInfo = publicInfo(), getUserConfirmation, wrap = (x) => x } = {}) {
	const ref = React.createRef();
	const tree = (show) => wrap(
		<MemoryRouter initialEntries={['/collections/7']} getUserConfirmation={getUserConfirmation}>
			<DataContextProvider ref={ref}>
				{show && (
					<Switch>
						<Route exact path="/collections/:id" render={(props) => (
							<CollectionWorkspace collectionId={props.match.params.id} libraryRequest={api.request}
								getPublicTemplates={({ success }) => success({ templates: [] })}
								getTemplateInfo={getTemplateInfo} getDoc={() => {}} editorMode={null}
								navigate={(path) => props.history.push(path)} />
						)} />
						<Route render={() => <div data-testid="elsewhere" />} />
					</Switch>
				)}
			</DataContextProvider>
		</MemoryRouter>
	);
	const utils = render(tree(false));
	const ctx = ref.current;
	ctx.navigateTo = jest.fn();
	ctx.reloadPage = jest.fn();
	act(() => { ctx.setState({ token: 'tkn' }); });
	utils.rerender(tree(true));
	return { ctx, utils, getTemplateInfo, rerender: () => utils.rerender(tree(true)), unmount: utils.unmount };
}

const panel = (key) => screen.getByTestId(`panel-${key}`);
const inPanel = (key) => within(panel(key));
const codeOf = (key) => inPanel(key).getByTestId('code');
const typeIn = (key, value) => fireEvent.change(codeOf(key), { target: { value } });
const press = (key, name) => fireEvent.click(inPanel(key).getByTestId(`key-${name}`));
const sidebar = () => within(screen.getByTestId('collection-items'));
const openFromSidebar = (name) => fireEvent.click(sidebar().getByText(name));

beforeEach(() => {
	backend.calls = [];
	backend.projects = { 7: project(7, 'Farm', 'LOG(7);', false), 8: project(8, 'Mine', 'LOG(8);', true), 5: ctrlProject(),
		99: project(99, 'Farm-copy', 'MINE7();', false) };
	backend.templates = { 9: { id: 9, name: 'ores', description: '', code: 'ORES();', revision: 'sha256:t9-0' } };
	window.localStorage.clear();
	document.title = 'Rocket';
});

test('helpers: tabs per element, closing, moving and remembered tabs', () => {
	expect(workspace.tabForItem(flat)).toEqual({ key: 'p:7', name: 'Farm', kind: 'project', projectId: 7 });
	expect(workspace.tabForItem(genjin)).toEqual({ key: 'p:8', name: 'Mine', kind: 'project', projectId: 8 });
	expect(workspace.tabForItem(ownTemplate)).toEqual({ key: 't:9', name: 'ores', kind: 'template', templateId: 9, libraryId: 4, libraryName: 'kit' });
	expect(workspace.tabForItem(publicTemplate)).toEqual({ key: 't:12', name: 'more-taxon', kind: 'read', importPath: 'jeff.taxon.more-taxon' });
	expect(workspace.tabForItem({ ...flat, read_only: true })).toEqual({ key: 'p:7', name: 'Farm', kind: 'read', importPath: 'federal.@.Farm' });
	expect(workspace.tabForItem(gone)).toBeNull();
	expect(workspace.targetOfTab(workspace.tabForProjectId('99'))).toEqual({ project_id: 99 });

	const tabs = ['a', 'b', 'c'].map(key => ({ key }));
	expect(workspace.closeTab(tabs, 'b', 'b')).toEqual({ tabs: [{ key: 'a' }, { key: 'c' }], active: 'c' });
	expect(workspace.closeTab(tabs, 'c', 'c').active).toBe('b');
	expect(workspace.closeTab(tabs, 'a', 'c').active).toBe('c');
	expect(workspace.closeTab([{ key: 'a' }], 'a', 'a')).toEqual({ tabs: [], active: null });
	expect(workspace.openTab(tabs, { key: 'b' })).toBe(tabs);

	const items = [flat, genjin, ctrl];
	expect(workspace.moveItemIds(items, 2, 0)).toEqual([3, 1, 2]);
	expect(workspace.moveItemIds(items, 0, 2)).toEqual([2, 3, 1]);
	expect(workspace.moveItemIds(items, 1, 1)).toBeNull();

	workspace.saveTabs(7, [workspace.tabForItem(flat), workspace.tabForItem(ownTemplate), workspace.tabForProjectId(99)], 't:9');
	// The template left the collection and the copy was never in it: only the flat tab comes back.
	expect(workspace.restoreTabs(7, [flat, genjin])).toEqual({ tabs: [workspace.tabForItem(flat)], active: 'p:7' });
	expect(workspace.restoreTabs(8, [flat])).toEqual({ tabs: [], active: null });
	window.localStorage.setItem(workspace.storageKey(7), '{broken');
	expect(workspace.restoreTabs(7, [flat])).toEqual({ tabs: [], active: null });
	const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
	expect(() => workspace.saveTabs(7, [], null, broken)).not.toThrow();
	expect(workspace.restoreTabs(7, [flat], broken)).toEqual({ tabs: [], active: null });

	expect(templateInfoArgs('jeff.@.miner')).toEqual({ library: 'jeff.@', name: 'miner' });
	expect(templateInfoArgs('x')).toBeNull();
	expect([flat, ctrl, ownTemplate].map(kindLabel)).toEqual(['Flat', 'CTRL', 'Template']);
	expect([{ project_id: 1 }, { template_id: 2 }, { import_path: 'a.b.c' }].map(targetKey)).toEqual(['p:1', 't:2', 'i:a.b.c']);
	expect(addedMessage(2, 3)).toBe('2 elements added, 1 already in the collection');
	expect(addedMessage(1, 1)).toBe('1 element added');
});

test('decision 12: flat, Genjin, CTRL and a public template open together keep their state', async () => {
	const api = fakeApi({ 'get /collections/7': () => [true, { collection: collection([flat, genjin, ctrl, ownTemplate, publicTemplate, gone]) }] });
	mount(api);
	expect(await screen.findByTestId('no-tabs')).toBeTruthy();

	openFromSidebar('Farm');
	await wait(() => expect(codeOf('p:7').value).toBe('LOG(7);'));
	typeIn('p:7', 'EDIT7();');
	expect(await screen.findByTestId('dirty-p:7')).toBeTruthy();

	openFromSidebar('Mine');
	await wait(() => expect(codeOf('p:8').value).toBe('LOG(8);'));
	typeIn('p:8', 'EDIT8();');
	// Decision 9: the hidden tab stays mounted with visibility hidden, never display none.
	expect(panel('p:7').style.visibility).toBe('hidden');
	expect(panel('p:7').style.display).not.toBe('none');
	expect(panel('p:8').style.visibility).toBe('visible');
	expect(codeOf('p:7').value).toBe('EDIT7();');
	expect(document.title).toBe('Rocket · Mine');

	openFromSidebar('Ctrl');
	expect(await inPanel('p:5').findByText('federal • Ctrl')).toBeTruthy();

	openFromSidebar('ores');
	await wait(() => expect(codeOf('t:9').value).toBe('ORES();'));
	typeIn('t:9', 'ORES2();');
	expect(await screen.findByTestId('dirty-t:9')).toBeTruthy();

	openFromSidebar('more-taxon');
	expect(await inPanel('t:12').findByText('Public one')).toBeTruthy();
	expect(codeOf('t:12').value).toBe('PUBLIC();');
	expect(codeOf('t:12').readOnly).toBe(true);
	expect(inPanel('t:12').queryByTestId('key-save')).toBeNull();
	expect(inPanel('t:12').getByText('read only')).toBeTruthy();

	// Unavailable elements open nothing.
	fireEvent.click(sidebar().getByText('Unavailable'));
	expect(screen.getAllByRole('tab')).toHaveLength(5);

	// Back to the first tabs: nothing was lost.
	fireEvent.click(screen.getByTestId('tab-p:7'));
	expect(panel('p:7').style.visibility).toBe('visible');
	expect(codeOf('p:7').value).toBe('EDIT7();');
	expect(codeOf('p:8').value).toBe('EDIT8();');
	expect(codeOf('t:9').value).toBe('ORES2();');
	expect(screen.getAllByTestId('embedded-editor')).toHaveLength(4);

	// Saving the flat tab clears its ●; the others stay pending.
	press('p:7', 'save');
	await wait(() => expect(backend.projects[7].macro.code).toBe('EDIT7();'));
	await wait(() => expect(screen.queryByTestId('dirty-p:7')).toBeNull());
	expect(screen.getByTestId('dirty-p:8')).toBeTruthy();

	// Closing a pending tab asks; "Keep editing" keeps it, "Discard and close" closes it.
	fireEvent.click(screen.getByTestId('dirty-p:8'));
	fireEvent.click(await screen.findByText('Keep editing'));
	expect(screen.getByTestId('tab-p:8')).toBeTruthy();
	fireEvent.click(screen.getByTestId('dirty-p:8'));
	fireEvent.click(await screen.findByText('Discard and close'));
	await wait(() => expect(screen.queryByTestId('tab-p:8')).toBeNull());

	// A tab without changes closes at once.
	fireEvent.click(screen.getByLabelText('close-t:12'));
	expect(screen.queryByTestId('tab-t:12')).toBeNull();

	const saves = backend.calls.filter(c => c.op === 'save' || c.op === 'template-save');
	expect(saves).toEqual([{ op: 'save', id: 7, expectedRevision: 'sha256:7-0' }]);
	expect(backend.projects[8].macro.code).toBe('LOG(8);');
}, 30000);

test('the template tab is pending until saved, and CTRL reports changes against the last save', async () => {
	const api = fakeApi({ 'get /collections/7': () => [true, { collection: collection([ownTemplate]) }] });
	mount(api);
	await screen.findByText('ores');
	openFromSidebar('ores');
	await wait(() => expect(codeOf('t:9').value).toBe('ORES();'));
	typeIn('t:9', 'ORES2();');
	expect(await screen.findByTestId('dirty-t:9')).toBeTruthy();
	typeIn('t:9', 'ORES();');
	await wait(() => expect(screen.queryByTestId('dirty-t:9')).toBeNull());
	typeIn('t:9', 'ORES3();');
	press('t:9', 'save');
	await wait(() => expect(backend.templates[9].code).toBe('ORES3();'));
	await wait(() => expect(screen.queryByTestId('dirty-t:9')).toBeNull());
});

test('CTRL editor: onDirtyChange compares macroModel with the last saved model', () => {
	const Macro = require('./Macro').default;
	const onDirtyChange = jest.fn();
	const ref = React.createRef();
	let saved = null;
	render(<Macro ref={ref} project={ctrlProject()} embedded active onDirtyChange={onDirtyChange}
		saveMacro={({ macro, success }) => { saved = macro; success({}); }} getBuild={() => {}} />);
	expect(onDirtyChange).not.toHaveBeenCalled();
	act(() => { ref.current.setState({ description: 'changed' }); });
	expect(onDirtyChange).toHaveBeenLastCalledWith(true);
	act(() => { ref.current.setState({ description: '' }); });
	expect(onDirtyChange).toHaveBeenLastCalledWith(false);
	act(() => { ref.current.setState({ description: 'changed' }); });
	act(() => { ref.current.deployMacro({ launch: false }); });
	expect(saved.description).toBe('changed');
	expect(onDirtyChange).toHaveBeenLastCalledWith(false);
	act(() => { ref.current.setState({ description: '' }); });
	expect(onDirtyChange).toHaveBeenLastCalledWith(true);
});

test('leaving the page with pending tabs asks first (router Prompt and beforeunload)', async () => {
	let answer = null;
	const getUserConfirmation = jest.fn((message, callback) => { answer = callback; });
	const api = fakeApi({ 'get /collections/7': () => [true, { collection: collection([flat]) }] });
	mount(api, { getUserConfirmation });
	await screen.findByText('Farm');
	openFromSidebar('Farm');
	await wait(() => expect(codeOf('p:7').value).toBe('LOG(7);'));

	const quiet = new Event('beforeunload', { cancelable: true });
	window.dispatchEvent(quiet);
	expect(quiet.defaultPrevented).toBe(false);

	typeIn('p:7', 'EDIT7();');
	await screen.findByTestId('dirty-p:7');
	const unload = new Event('beforeunload', { cancelable: true });
	window.dispatchEvent(unload);
	expect(unload.defaultPrevented).toBe(true);

	fireEvent.click(screen.getByLabelText('back-to-collections'));
	expect(getUserConfirmation).toHaveBeenCalledWith(workspace.LEAVE_MESSAGE, expect.any(Function));
	act(() => answer(false));
	expect(screen.queryByTestId('elsewhere')).toBeNull();
	expect(codeOf('p:7').value).toBe('EDIT7();');

	fireEvent.click(screen.getByLabelText('back-to-collections'));
	act(() => answer(true));
	expect(await screen.findByTestId('elsewhere')).toBeTruthy();
});

test('"Save as new" opens the copy in a new tab outside the collection, with "Add to collection"', async () => {
	const api = fakeApi({
		'get /collections/7': () => [true, { collection: collection([flat]) }],
		'post /collections/7/items': () => [true, { added: 1, collection: collection([flat, copyItem], 'sha256:r2') }],
	});
	mount(api);
	await screen.findByText('Farm');
	openFromSidebar('Farm');
	await wait(() => expect(codeOf('p:7').value).toBe('LOG(7);'));
	backend.projects[7].revision = 'sha256:7-theirs';
	typeIn('p:7', 'MINE7();');
	press('p:7', 'save');
	fireEvent.click(await screen.findByText('Save as Farm-copy'));

	expect(await screen.findByTestId('tab-p:99')).toBeTruthy();
	await wait(() => expect(codeOf('p:99').value).toBe('MINE7();'));
	expect(screen.getByTestId('tab-p:99').getAttribute('aria-selected')).toBe('true');
	expect(screen.getByTestId('tab-p:99').title).toBe('Farm-copy · not in this collection');
	expect(panel('p:7').style.visibility).toBe('hidden');

	fireEvent.click(screen.getByLabelText('add-to-collection-p:99'));
	expect(await screen.findByText('1 element added')).toBeTruthy();
	expect(api.calls.find(c => c.method === 'post').data).toEqual({ items: [{ project_id: 99 }], expected_revision: 'sha256:r1' });
	await wait(() => expect(screen.queryByLabelText('add-to-collection-p:99')).toBeNull());
	expect(sidebar().getByText('Farm-copy')).toBeTruthy();
});

test('open tabs and the active one are remembered per collection', async () => {
	let items = [flat, ownTemplate, genjin];
	const api = fakeApi({ 'get /collections/7': () => [true, { collection: collection(items) }] });
	const first = mount(api);
	await screen.findByText('Farm');
	openFromSidebar('Farm');
	openFromSidebar('ores');
	openFromSidebar('Mine');
	fireEvent.click(screen.getByTestId('tab-t:9'));
	await wait(() => expect(JSON.parse(window.localStorage.getItem('rocket.collection.7.tabs')))
		.toEqual({ open: ['p:7', 't:9', 'p:8'], active: 't:9' }));
	first.unmount();

	// The template left the collection meanwhile: it is not restored.
	items = [flat, genjin];
	mount(api);
	expect(await screen.findByTestId('tab-p:7')).toBeTruthy();
	expect(screen.getByTestId('tab-p:8')).toBeTruthy();
	expect(screen.queryByTestId('tab-t:9')).toBeNull();
	expect(screen.getByTestId('tab-p:7').getAttribute('aria-selected')).toBe('true');
});

test('sidebar: icon per type, read only and unavailable marks, menu to move up and remove with the revision', async () => {
	const api = fakeApi({
		'get /collections/7': () => [true, { collection: collection([flat, genjin, ctrl, ownTemplate, publicTemplate, gone]) }],
		'post /collections/7/items/order': () => [true, { collection: collection([genjin, flat, ctrl, ownTemplate, publicTemplate, gone], 'sha256:r2') }],
		'delete /collections/7/items': () => [true, { collection: collection([genjin, ctrl, ownTemplate, publicTemplate, gone], 'sha256:r3') }],
	});
	mount(api);
	await screen.findByText('Farm');
	['1-flat', '2-genjin', '3-structured', '4-template', '5-template'].forEach(id => expect(screen.getByTestId(`icon-${id}`)).toBeTruthy());
	expect(within(screen.getByTestId('item-5')).getByText('read only')).toBeTruthy();
	expect(within(screen.getByTestId('item-6')).getByText('unavailable')).toBeTruthy();

	fireEvent.contextMenu(screen.getByTestId('item-2'));
	fireEvent.click(await screen.findByLabelText('move-up-2'));
	await wait(() => expect(sidebar().getAllByRole('button')[0].getAttribute('data-testid')).toBe('item-2'));
	// Removing asks first: "Cancel" keeps the element and sends nothing.
	fireEvent.click(screen.getByLabelText('unlink-1'));
	expect(await screen.findByText('"Farm" leaves the collection "miner". The project itself is not deleted.')).toBeTruthy();
	fireEvent.click(screen.getByText('Cancel'));
	await wait(() => expect(screen.queryByText('Remove from collection?')).toBeNull());
	expect(api.calls).toHaveLength(2);
	expect(sidebar().getByText('Farm')).toBeTruthy();
	fireEvent.click(screen.getByLabelText('unlink-1'));
	fireEvent.click(await screen.findByText('Remove'));
	await wait(() => expect(sidebar().queryByText('Farm')).toBeNull());
	expect(api.calls[1].data).toEqual({ item_ids: [2, 1, 3, 4, 5, 6], expected_revision: 'sha256:r1' });
	expect(api.calls[2].data).toEqual({ item_ids: [1], expected_revision: 'sha256:r2' });

	// The first element cannot move up.
	fireEvent.click(screen.getByLabelText('more-2'));
	const moveUp = await screen.findByLabelText('move-up-2');
	expect(moveUp.getAttribute('aria-disabled')).toBe('true');
});

test('a stale revision on reorder reloads the collection', async () => {
	let gets = 0;
	const api = fakeApi({
		'get /collections/7': () => { gets += 1; return [true, { collection: collection(gets === 1 ? [flat, genjin] : [genjin, flat, ownTemplate], `sha256:g${gets}`) }]; },
		'post /collections/7/items/order': () => [false, { status: 409, data: { code: 'revision_conflict', current_revision: 'sha256:g2' }, message: 'changed' }],
	});
	mount(api);
	await screen.findByText('Mine');
	fireEvent.click(screen.getByLabelText('more-2'));
	fireEvent.click(await screen.findByLabelText('move-up-2'));
	expect(await screen.findByText(STALE_MESSAGE)).toBeTruthy();
	expect(await sidebar().findByText('ores')).toBeTruthy();
});

test('an unknown collection says so', async () => {
	mount(fakeApi({}));
	expect(await screen.findByTestId('collection-missing')).toBeTruthy();
});

test('the sidebar collapses and comes back', async () => {
	mount(fakeApi({ 'get /collections/7': () => [true, { collection: collection([flat]) }] }));
	await screen.findByText('Farm');
	fireEvent.click(screen.getByLabelText('collapse-sidebar'));
	expect(screen.queryByText('Farm')).toBeNull();
	fireEvent.click(screen.getByLabelText('expand-sidebar'));
	expect(screen.getByText('Farm')).toBeTruthy();
});

test('picker: three tabs, multiple selection, one items_add call', async () => {
	const api = fakeApi({
		'get /collections/7': () => [true, { collection: collection([]) }],
		'get /projects?*': (_, path) => [true, {
			projects: path.includes('q=ctrl')
				? [{ id: 57, macro: { name: 'miner-ctrl', protocol: 'CTRL' }, genjin: null, dev: 'federal' }]
				: [{ id: 253, macro: { name: 'miner-flat' }, genjin: null, dev: 'federal' },
				   { id: 195, macro: { name: 'miner-genjin' }, genjin: { x: 1 }, dev: 'federal' }],
			pagination: { page: 1, total_pages: 1, has_next: false, has_previous: false },
		}],
		'get /libraries': () => [true, { libraries: [{ id: 4, name: 'kit', templates: [{ id: 9, name: 'ores' }] }] }],
		'post /collections/7/items': () => [true, { added: 3, collection: collection([flat, ctrl, ownTemplate, publicTemplate], 'sha256:r2') }],
	});
	const ref = React.createRef();
	render(
		<MemoryRouter>
			<DataContextProvider ref={ref}>
				<CollectionWorkspace collectionId="7" libraryRequest={api.request} navigate={() => {}} getTemplateInfo={() => {}}
					getPublicTemplates={({ success }) => success({ templates: [
						{ devname: 'jeff', projects: [{ name: 'miner' }], libraries: [{ name: 'taxon', templates: ['more-taxon'] }] },
						{ devname: 'other', projects: [{ name: 'x' }], libraries: [] },
					] })} />
			</DataContextProvider>
		</MemoryRouter>
	);
	fireEvent.click(await screen.findByLabelText('add-elements'));
	expect(await screen.findByText('Genjin · federal')).toBeTruthy();
	fireEvent.click(screen.getByLabelText('pick-p:253'));
	fireEvent.change(screen.getByTestId('picker-project-search'), { target: { value: 'ctrl' } });
	fireEvent.keyPress(screen.getByTestId('picker-project-search'), { key: 'Enter', code: 'Enter', charCode: 13 });
	fireEvent.click(await screen.findByLabelText('pick-p:57'));
	fireEvent.click(screen.getByText('My libraries'));
	fireEvent.click(await screen.findByLabelText('pick-t:9'));
	fireEvent.click(screen.getByText('Public'));
	fireEvent.change(await screen.findByTestId('picker-public-filter'), { target: { value: 'jef' } });
	fireEvent.click(screen.getByLabelText('pick-i:jeff.taxon.more-taxon'));
	expect(screen.getByTestId('picker-count').textContent).toBe('4 selected');
	fireEvent.click(screen.getByText('Add'));
	expect(await screen.findByText('3 elements added, 1 already in the collection')).toBeTruthy();
	const adds = api.calls.filter(c => c.method === 'post' && c.path === '/collections/7/items');
	expect(adds).toHaveLength(1);
	expect(adds[0].data).toEqual({
		items: [{ project_id: 253 }, { project_id: 57 }, { template_id: 9 }, { import_path: 'jeff.taxon.more-taxon' }],
		expected_revision: 'sha256:r1',
	});
});

test('page text follows the dark theme, and the picker marks what is already linked', async () => {
	const { ThemeProvider } = require('@material-ui/core/styles');
	const theme = require('./theme').default;
	const api = fakeApi({
		'get /collections/7': () => [true, { collection: collection([{ ...flat, project_id: 253 }, publicTemplate]) }],
		'get /projects?*': () => [true, { projects: [
			{ id: 253, macro: { name: 'miner-flat' }, dev: 'federal' }, { id: 57, macro: { name: 'miner-ctrl', protocol: 'CTRL' }, dev: 'federal' },
		], pagination: null }],
	});
	mount(api, { wrap: (tree) => <ThemeProvider theme={theme}>{tree}</ThemeProvider> });
	await screen.findByText('Farm');
	expect(window.getComputedStyle(screen.getByTestId('collection-page')).color).toBe('rgb(244, 247, 251)');
	fireEvent.click(screen.getByLabelText('add-elements'));
	const linked = await screen.findByLabelText('pick-p:253');
	expect(linked.checked).toBe(true);
	expect(linked.disabled).toBe(true);
	expect(screen.getByLabelText('pick-p:57').disabled).toBe(false);
});

// SPR-2026-18 PO test (B8): jsdom has no layout, so the height chain is checked
// by its styles. From the tab panel down to EditorFrame every box must have a
// height, or Ace measures 0 and the editor shows blank.
test('B8: every box between the tab panel and an editable editor has a height', async () => {
	const api = fakeApi({ 'get /collections/7': () => [true, { collection: collection([flat, genjin, ownTemplate]) }] });
	mount(api);
	await screen.findByText('Farm');
	openFromSidebar('Farm');
	openFromSidebar('Mine');
	openFromSidebar('ores');
	for (const key of ['p:7', 'p:8', 't:9']) {
		await wait(() => expect(inPanel(key).getByTestId('code')).toBeTruthy());
		const frame = inPanel(key).getByTestId('embedded-editor');
		const gaps = [];
		for (let node = frame.parentElement; node !== panel(key); node = node.parentElement) {
			if (node.style.height !== '100%') gaps.push(node.outerHTML.slice(0, 80));
		}
		expect({ key, gaps }).toEqual({ key, gaps: [] });
		expect(frame.style.height).toBe('100%');
	}
});

test('B19: a tab keeps its name after its element is unlinked', async () => {
	const api = fakeApi({
		'get /collections/7': () => [true, { collection: collection([flat, ownTemplate]) }],
		'delete /collections/7/items': () => [true, { collection: collection([flat], 'sha256:r2') }],
	});
	mount(api);
	await screen.findByText('ores');
	openFromSidebar('ores');
	await wait(() => expect(codeOf('t:9').value).toBe('ORES();'));
	fireEvent.click(screen.getByLabelText('unlink-4'));
	expect(await screen.findByText('"ores" leaves the collection "miner". The template itself is not deleted.')).toBeTruthy();
	fireEvent.click(screen.getByText('Remove'));
	await wait(() => expect(sidebar().queryByText('ores')).toBeNull());
	expect(screen.getByTestId('tab-t:9').title).toBe('ores · not in this collection');
	expect(within(screen.getByTestId('tab-t:9')).getByText('ores')).toBeTruthy();
});

test('B9: the editor of the tab brought to front gets the focus, so Ctrl+S works at once', async () => {
	const api = fakeApi({ 'get /collections/7': () => [true, { collection: collection([flat, genjin, publicTemplate]) }] });
	mount(api);
	await screen.findByText('Farm');
	openFromSidebar('Farm');
	await wait(() => expect(document.activeElement).toBe(codeOf('p:7')));
	openFromSidebar('Mine');
	await wait(() => expect(document.activeElement).toBe(codeOf('p:8')));
	fireEvent.click(screen.getByTestId('tab-p:7'));
	await wait(() => expect(document.activeElement).toBe(codeOf('p:7')));
	// The read only editor is not focused (nothing to type there).
	openFromSidebar('more-taxon');
	await inPanel('t:12').findByText('Public one');
	await new Promise((resolve) => setTimeout(resolve, 10));
	expect(document.activeElement).not.toBe(codeOf('t:12'));
});
