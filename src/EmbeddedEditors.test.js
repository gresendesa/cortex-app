// B-038 / SPR-2026-17 decision 12: two embedded editors mounted together save,
// compile (Ctrl+K) and resolve save conflicts independently, with the real
// DataContext. The backend is a fake Server module.
import React from 'react';
import { act, fireEvent, render, screen, wait, within } from '@testing-library/react';

jest.mock('react-ace', () => {
	const React = require('react');
	// One box per Ace instance: the code and one button per key binding, so a
	// shortcut runs the commands of that instance only.
	const Ace = (props) => (
		<div data-testid={`ace-${props.name}`} data-ace="1">
			<textarea data-testid="code" value={props.value || ''} onChange={(e) => props.onChange && props.onChange(e.target.value)} />
			{(props.commands || []).map(c => (
				<button key={c.name} data-testid={`key-${c.name}`} onClick={() => c.exec()}>{c.name}</button>
			))}
		</div>
	);
	return { __esModule: true, default: Ace };
});
jest.mock('./uis/BuildPanel', () => ({ open, code, projectName }) => (open ? <pre data-testid={`build-${projectName}`}>{code}</pre> : null));
jest.mock('./aceResolver', () => ({}));

// Backend: projects with a revision; a save with a stale revision is a 409.
const backend = { projects: {}, templates: {}, versions: [], calls: [], nextId: 99 };
jest.mock('./server', () => class FakeServer {
	getMacro({ id, success }) {
		backend.calls.push({ op: 'get', id: Number(id) });
		const p = backend.projects[id];
		success({ detail: 'ok', project: JSON.parse(JSON.stringify(p)) });
	}
	updateMacro({ id, macro, genjin, expectedRevision, overwriteRevision, success, error }) {
		backend.calls.push({ op: 'save', id: Number(id), expectedRevision, overwriteRevision });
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
	getBuild({ id, success }) {
		backend.calls.push({ op: 'build', id: Number(id) });
		success({ build: `BUILD OF ${backend.projects[id].macro.code}` });
	}
	libraryRequest({ method, path, data, success, error }) {
		backend.calls.push({ op: 'library', method, path });
		let m = /^\/project\/(\d+)\/versions$/.exec(path);
		if (m) { success({ can_manage: true, draft: { revision: backend.projects[m[1]].revision, differs_from_default: false }, versions: backend.versions }); return; }
		m = /^\/project\/(\d+)\/versions\/(\d+)$/.exec(path);
		if (m) { success({ can_manage: true, version: backend.versions.find(v => String(v.id) === m[2]) }); return; }
		m = /^\/project\/(\d+)\/versions\/(\d+)\/compare/.exec(path);
		if (m) { success({ identical: true, changes: [], change_count: 0 }); return; }
		m = /^\/libraries\/(\d+)\/templates\/(\d+)$/.exec(path);
		if (m) {
			const t = backend.templates[m[2]];
			if (method === 'get') { success({ template: { ...t } }); return; }
			if (method === 'patch') {
				if (!data.overwrite_revision && data.expected_revision !== t.revision) {
					error({ status: 409, data: { code: 'revision_conflict', current_revision: t.revision }, message: 'changed' }); return;
				}
				Object.assign(t, { name: data.name, code: data.code, description: data.description, revision: `sha256:t${m[2]}-${backend.calls.length}` });
				success({ template: { ...t } }); return;
			}
		}
		success({});
	}
	getMacros({ success }) { success({ projects: [], pagination: null }); }
});

const DataContextProvider = require('./contexts/DataContext').default;
const EmbeddedProject = require('./EmbeddedProject').default;

const project = (id, name, code, genjin) => ({
	id, genjin, dev: 'federal', revision: `sha256:${id}-0`, collaborators: [],
	macro: { name, code, csid: name, description: '', type: 'Main', protocol: 'NONE', public: false },
});

const box = (id) => screen.getByTestId(`box-${id}`);
const editorIn = (id) => within(box(id));
const typeCode = (id, value) => fireEvent.change(editorIn(id).getByTestId('code'), { target: { value } });
const press = (id, key) => fireEvent.click(editorIn(id).getByTestId(`key-${key}`));

function mountTwo({ onOpenProject = jest.fn() } = {}) {
	const ref = React.createRef();
	const tree = (show) => (
		<DataContextProvider ref={ref}>
			{show && (
				<div>
					<div data-testid="box-7" style={{ height: 400 }}>
						<EmbeddedProject projectId={7} active onOpenProject={onOpenProject} />
					</div>
					<div data-testid="box-8" style={{ height: 400 }}>
						<EmbeddedProject projectId={8} active={false} onOpenProject={onOpenProject} />
					</div>
				</div>
			)}
		</DataContextProvider>
	);
	const utils = render(tree(false));
	const ctx = ref.current;
	ctx.navigateTo = jest.fn();
	ctx.reloadPage = jest.fn();
	act(() => { ctx.setState({ token: 'tkn' }); });
	utils.rerender(tree(true));
	return { ctx, onOpenProject };
}

beforeEach(() => {
	backend.calls = [];
	backend.projects = {
		7: project(7, 'Farm', 'LOG(7);', false),
		8: project(8, 'Mine', 'LOG(8);', true),
	};
	backend.templates = { 9: { id: 9, name: 'ores', description: '', code: 'ORES();', revision: 'sha256:t9-0' } };
	backend.versions = [];
	document.title = 'Rocket';
});

test('two embedded editors live in their boxes, not in full screen dialogs', async () => {
	mountTwo();
	await wait(() => expect(editorIn(8).getByTestId('code').value).toBe('LOG(8);'));
	expect(editorIn(7).getByTestId('code').value).toBe('LOG(7);');
	expect(screen.getAllByTestId('embedded-editor')).toHaveLength(2);
	expect(screen.queryByRole('dialog')).toBeNull();
	const names = Array.from(document.querySelectorAll('[data-ace]')).map(n => n.getAttribute('data-testid'));
	expect(new Set(names).size).toBe(2);
	expect(names.every(n => n !== 'ace-UNIQUE_ID_OF_DIV')).toBe(true);
	// Only the active editor owns the page title.
	expect(document.title).toBe('Rocket · Farm');
});

test('each editor saves and compiles (Ctrl+S, Ctrl+K) only its own project', async () => {
	mountTwo();
	await wait(() => expect(editorIn(8).getByTestId('code').value).toBe('LOG(8);'));

	typeCode(7, 'LOG(70);');
	typeCode(8, 'LOG(80);');
	press(7, 'save');
	await wait(() => expect(backend.projects[7].macro.code).toBe('LOG(70);'));
	expect(backend.projects[8].macro.code).toBe('LOG(8);');
	expect(backend.calls.filter(c => c.op === 'save')).toEqual([{ op: 'save', id: 7, expectedRevision: 'sha256:7-0', overwriteRevision: null }]);
	// The other editor keeps its unsaved edit.
	expect(editorIn(8).getByTestId('code').value).toBe('LOG(80);');

	press(8, 'kode');
	expect(await screen.findByTestId('build-Mine')).toBeTruthy();
	expect(screen.getByTestId('build-Mine').textContent).toBe('BUILD OF LOG(8);');
	expect(screen.queryByTestId('build-Farm')).toBeNull();
	expect(backend.calls.filter(c => c.op === 'build')).toEqual([{ op: 'build', id: 8 }]);

	press(8, 'save');
	await wait(() => expect(backend.projects[8].macro.code).toBe('LOG(80);'));
	expect(backend.calls.filter(c => c.op === 'save')[1]).toMatchObject({ id: 8, expectedRevision: 'sha256:8-0' });
});

test('a conflict in one editor reloads only that editor; the other keeps its edits', async () => {
	const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
	const { ctx } = mountTwo();
	await wait(() => expect(editorIn(8).getByTestId('code').value).toBe('LOG(8);'));

	// Someone else (MCP, another browser) changes project 8.
	backend.projects[8].macro = { ...backend.projects[8].macro, code: 'THEIRS();' };
	backend.projects[8].revision = 'sha256:8-theirs';

	typeCode(7, 'MINE7();');
	typeCode(8, 'MINE8();');
	press(8, 'save');
	fireEvent.click(await screen.findByText('Discard and reload'));

	await wait(() => expect(editorIn(8).getByTestId('code').value).toBe('THEIRS();'));
	expect(ctx.reloadPage).not.toHaveBeenCalled();
	expect(ctx.navigateTo).not.toHaveBeenCalled();
	expect(backend.calls.filter(c => c.op === 'get').map(c => c.id)).toEqual([7, 8, 8]);
	expect(editorIn(7).getByTestId('code').value).toBe('MINE7();');

	// After the reload, editor 8 saves with the new revision.
	typeCode(8, 'MERGED();');
	press(8, 'save');
	await wait(() => expect(backend.projects[8].macro.code).toBe('MERGED();'));
	expect(backend.calls.filter(c => c.op === 'save').pop()).toMatchObject({ id: 8, expectedRevision: 'sha256:8-theirs' });
	confirm.mockRestore();
});

test('overwrite and save as new resolve inside the editor that had the conflict', async () => {
	const { ctx, onOpenProject } = mountTwo();
	await wait(() => expect(editorIn(8).getByTestId('code').value).toBe('LOG(8);'));
	backend.projects[7].revision = 'sha256:7-theirs';

	typeCode(7, 'MINE7();');
	press(7, 'save');
	fireEvent.click(await screen.findByText('Save as Farm-copy'));
	await wait(() => expect(onOpenProject).toHaveBeenCalledWith({ id: 99, path: '/project/flat/99' }));
	expect(ctx.navigateTo).not.toHaveBeenCalled();
	expect(backend.calls.filter(c => c.op === 'create')).toEqual([{ op: 'create', name: 'Farm-copy' }]);

	press(7, 'save');
	fireEvent.change(await screen.findByTestId('save-conflict-confirmation'), { target: { value: 'Farm' } });
	fireEvent.click(screen.getByText('Overwrite'));
	await wait(() => expect(backend.projects[7].macro.code).toBe('MINE7();'));
	expect(backend.calls.filter(c => c.op === 'save').pop()).toMatchObject({ id: 7, overwriteRevision: 'sha256:7-theirs' });
	expect(backend.projects[8].macro.code).toBe('LOG(8);');
});

test('paging or searching the project list never swaps an open editor', async () => {
	const { ctx } = mountTwo();
	await wait(() => expect(editorIn(8).getByTestId('code').value).toBe('LOG(8);'));
	typeCode(7, 'UNSAVED();');
	// fetchMacros replaces the list with summaries of another page.
	act(() => { ctx.setState({ macros: [{ id: 31, macro: { name: 'Other' } }] }); });
	expect(editorIn(7).getByTestId('code').value).toBe('UNSAVED();');
	press(7, 'save');
	await wait(() => expect(backend.projects[7].macro.code).toBe('UNSAVED();'));
	expect(backend.calls.filter(c => c.op === 'save').pop()).toMatchObject({ id: 7, expectedRevision: 'sha256:7-0' });
});

const EmbeddedTemplate = require('./EmbeddedTemplate').default;
const { MemoryRouter, Route } = require('react-router-dom');
const PlainMacro = require('./PlainMacro').default;
const TemplateEditor = require('./uis/TemplateEditor').default;

function mountOne(element) {
	const ref = React.createRef();
	const tree = (show) => <DataContextProvider ref={ref}>{show && element}</DataContextProvider>;
	const utils = render(tree(false));
	const ctx = ref.current;
	ctx.navigateTo = jest.fn();
	ctx.reloadPage = jest.fn();
	act(() => { ctx.setState({ token: 'tkn' }); });
	utils.rerender(tree(true));
	return ctx;
}

test('the back arrow of an embedded editor calls onClose, not the page router', async () => {
	const onClose = jest.fn();
	const before = window.location.pathname;
	mountOne(<div data-testid="box-7"><EmbeddedProject projectId={7} onClose={onClose} /></div>);
	await wait(() => expect(editorIn(7).getByTestId('code').value).toBe('LOG(7);'));
	fireEvent.click(document.querySelector('[data-testid="box-7"] header button'));
	expect(onClose).toHaveBeenCalledTimes(1);
	expect(window.location.pathname).toBe(before);
});

test('opening a version navigates inside the editor (MemoryRouter) and back to the draft', async () => {
	backend.versions = [{ id: 2, name: 'antes-da-ia', description: '', is_default: true, author: 'ana', author_kind: 'person',
		created_at: '2026-11-29T16:20:00Z', document: { macro: { name: 'Farm', code: 'LOG("v");' }, genjin: false } }];
	const before = window.location.pathname;
	mountOne(<div data-testid="box-7"><EmbeddedProject projectId={7} /></div>);
	await wait(() => expect(editorIn(7).getByTestId('code').value).toBe('LOG(7);'));
	fireEvent.click(await screen.findByTestId('version-selector'));
	fireEvent.click(await screen.findByTestId('version-item-2'));
	expect(await screen.findByTestId('version-band')).toBeTruthy();
	expect(window.location.pathname).toBe(before);
	fireEvent.click(screen.getAllByText('Voltar ao rascunho')[0]);
	await wait(() => expect(editorIn(7).getByTestId('code').value).toBe('LOG(7);'));
	expect(window.location.pathname).toBe(before);
});

test('an embedded CTRL editor saves with its own conflict scope', async () => {
	backend.projects[5] = {
		id: 5, genjin: false, dev: 'federal', revision: 'sha256:5-0', collaborators: [],
		macro: { name: 'Ctrl', description: '', debug: false, production: true, 'inner-protocol': 'TASK', protocol: 'CTRL',
			csid: 'ctrl', type: 'Main', pname: 'ctrl', entrypoint: '', endpoint: '', unsafe: null, dependencies: [], tasks: [],
			verbose: true, disabled_tasks: [] },
	};
	backend.projects[5].revision = 'sha256:5-0';
	const ctx = mountOne(
		<div>
			<div data-testid="box-5"><EmbeddedProject projectId={5} /></div>
			<div data-testid="box-7"><EmbeddedProject projectId={7} /></div>
		</div>
	);
	expect(await screen.findByText('federal • Ctrl')).toBeTruthy();
	await wait(() => expect(editorIn(7).getByTestId('code').value).toBe('LOG(7);'));
	expect(within(box(5)).getByTestId('embedded-editor')).toBeTruthy();

	backend.projects[5].revision = 'sha256:5-theirs';
	typeCode(7, 'KEEP7();');
	fireEvent.click(within(box(5)).getAllByLabelText('add task')[1]); // the Save icon
	await wait(() => expect(ctx.state.saveConflict && ctx.state.saveConflict.id).toBe(5));
	expect(ctx.state.saveConflict.owner).toBeTruthy();
	const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
	fireEvent.click(await screen.findByText('Discard and reload'));
	await wait(() => expect(backend.calls.filter(c => c.op === 'get' && c.id === 5)).toHaveLength(2));
	expect(ctx.reloadPage).not.toHaveBeenCalled();
	expect(editorIn(7).getByTestId('code').value).toBe('KEEP7();');
	confirm.mockRestore();
});

test('two embedded template editors save and resolve conflicts independently', async () => {
	backend.templates[10] = { id: 10, name: 'coal', description: '', code: 'COAL();', revision: 'sha256:t10-0' };
	const onClose = jest.fn();
	const request = (args) => new (require('./server'))({}).libraryRequest(args);
	render(
		<div>
			<div data-testid="box-9"><EmbeddedTemplate libraryId={4} libraryName="kit" templateId={9} libraryRequest={request} onClose={onClose} /></div>
			<div data-testid="box-10"><EmbeddedTemplate libraryId={4} libraryName="kit" templateId={10} libraryRequest={request} /></div>
		</div>
	);
	await wait(() => expect(editorIn(10).getByTestId('code').value).toBe('COAL();'));
	expect(editorIn(9).getByTestId('code').value).toBe('ORES();');
	expect(screen.getAllByTestId('embedded-editor')).toHaveLength(2);

	typeCode(9, 'ORES2();');
	press(9, 'save');
	await wait(() => expect(backend.templates[9].code).toBe('ORES2();'));
	expect(backend.templates[10].code).toBe('COAL();');

	backend.templates[10].revision = 'sha256:t10-theirs';
	backend.templates[10].code = 'THEIRS();';
	typeCode(9, 'ORES3();');
	typeCode(10, 'MINE();');
	press(10, 'save');
	const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
	fireEvent.click(await screen.findByText('Discard and reload'));
	await wait(() => expect(editorIn(10).getByTestId('code').value).toBe('THEIRS();'));
	expect(editorIn(9).getByTestId('code').value).toBe('ORES3();');
	confirm.mockRestore();

	fireEvent.click(document.querySelector('[data-testid="box-9"] header button'));
	expect(onClose).toHaveBeenCalledTimes(1);
});

test('not embedded (current routes): full screen Dialog, old Ace name, back goes to /projects, title set', () => {
	let location = null;
	render(
		<MemoryRouter initialEntries={['/project/flat/7']}>
			<PlainMacro project={backend.projects[7]} saveMacro={jest.fn()} getBuild={jest.fn()} versions={null} />
			<Route path="*" render={({ location: l }) => { location = l.pathname; return null; }} />
		</MemoryRouter>
	);
	expect(screen.getByRole('dialog')).toBeTruthy();
	expect(screen.queryByTestId('embedded-editor')).toBeNull();
	expect(screen.getByTestId('ace-UNIQUE_ID_OF_DIV')).toBeTruthy();
	expect(document.title).toBe('Rocket · Farm');
	fireEvent.click(screen.getByRole('dialog').querySelector('header button'));
	expect(location).toBe('/projects');
});

test('not embedded template editor: full screen Dialog and close calls setOpen(false)', () => {
	const setOpen = jest.fn();
	render(<TemplateEditor open setOpen={setOpen} template={backend.templates[9]} namespace={{ name: 'kit' }}
		saveTemplate={jest.fn()} showAlert={jest.fn()} />);
	expect(screen.getByRole('dialog')).toBeTruthy();
	expect(screen.getByTestId('ace-UNIQUE_ID_OF_DIV')).toBeTruthy();
	fireEvent.click(screen.getByRole('dialog').querySelector('header button'));
	expect(setOpen).toHaveBeenCalledWith(false);
});
