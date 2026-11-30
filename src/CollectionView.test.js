import React from 'react';
import { fireEvent, render, screen, wait } from '@testing-library/react';
import CollectionView, { addedMessage } from './CollectionView';
import { STALE_MESSAGE } from './Collections';
import { kindLabel, openAction, targetKey, templateInfoArgs } from './collectionClient';

jest.mock('./uis/BuildPanel', () => () => null);

const flat = { item_id: 1, kind: 'project', status: 'available', project_id: 253, name: 'miner-flat', owner: 'federal',
	project_kind: 'flat', read_only: false, import_path: 'federal.@.miner-flat' };
const ctrl = { item_id: 2, kind: 'project', status: 'available', project_id: 57, name: 'miner-ctrl', owner: 'federal',
	project_kind: 'structured', read_only: false, import_path: 'federal.@.miner-ctrl' };
const ownTemplate = { item_id: 3, kind: 'template', status: 'available', template_id: 9, library_id: 4, library: 'kit',
	name: 'ores', owner: 'federal', read_only: false, import_path: 'federal.kit.ores' };
const publicTemplate = { item_id: 4, kind: 'template', status: 'available', template_id: 12, library_id: 8, library: 'taxon',
	name: 'more-taxon', owner: 'jeff', read_only: true, import_path: 'jeff.taxon.more-taxon' };
const gone = { item_id: 5, kind: 'project', status: 'unavailable' };

const collection = (items, revision = 'sha256:r1') => ({ id: 7, name: 'miner', description: '', revision, items });

function fakeServer(routes) {
	const calls = [];
	const request = ({ method, path, data, success, error }) => {
		calls.push({ method, path, data });
		const key = Object.keys(routes).find(k => k === `${method} ${path}` || (k.endsWith('*') && `${method} ${path}`.startsWith(k.slice(0, -1))));
		if (!key) { error({ status: 404, data: { code: 'not_found' }, message: 'not found' }); return; }
		const [ok, body] = routes[key](data, path);
		Promise.resolve().then(() => (ok ? success(body) : error(body)));
	};
	return { calls, request };
}

function renderView(server, extra = {}) {
	const props = {
		collectionId: '7', libraryRequest: server.request, navigate: jest.fn(),
		getPublicTemplates: ({ success }) => success({ templates: [] }),
		getTemplateInfo: jest.fn(), editorMode: null, ...extra,
	};
	render(<CollectionView {...props} />);
	return props;
}

test('helpers: open action, import path, labels, keys', () => {
	expect(openAction(flat)).toEqual({ type: 'route', path: '/project/flat/253' });
	expect(openAction({ ...flat, project_kind: 'genjin' })).toEqual({ type: 'route', path: '/project/flat/253' });
	expect(openAction(ctrl)).toEqual({ type: 'route', path: '/project/57' });
	expect(openAction(ownTemplate)).toEqual({ type: 'route', path: '/libs' });
	expect(openAction(publicTemplate)).toEqual({ type: 'read', importPath: 'jeff.taxon.more-taxon' });
	expect(openAction(gone)).toEqual({ type: 'none' });
	expect(templateInfoArgs('jeff.@.miner')).toEqual({ library: 'jeff.@', name: 'miner' });
	expect(templateInfoArgs('jeff.taxon.more-taxon')).toEqual({ library: 'jeff.taxon', name: 'more-taxon' });
	expect(templateInfoArgs('x')).toBeNull();
	expect([flat, ctrl, ownTemplate].map(kindLabel)).toEqual(['Flat', 'CTRL', 'Template']);
	expect([{ project_id: 1 }, { template_id: 2 }, { import_path: 'a.b.c' }].map(targetKey)).toEqual(['p:1', 't:2', 'i:a.b.c']);
	expect(addedMessage(2, 3)).toBe('2 elements added, 1 already in the collection');
	expect(addedMessage(1, 1)).toBe('1 element added');
});

test('shows elements, read only and unavailable, and opens each one', async () => {
	const server = fakeServer({ 'get /collections/7': () => [true, { collection: collection([flat, ctrl, ownTemplate, publicTemplate, gone]) }] });
	const props = renderView(server, {
		getTemplateInfo: jest.fn(({ success }) => success({ detail: { name: 'more-taxon', library: 'taxon', dev: 'jeff', description: 'Public one', code: 'X' } })),
	});
	expect(await screen.findByText('miner-flat')).toBeTruthy();
	expect(screen.getByText('read only')).toBeTruthy();
	expect(screen.getByText('Unavailable')).toBeTruthy();
	expect(screen.queryByLabelText('move-up-5')).toBeNull();
	expect(screen.getByLabelText('unlink-5')).toBeTruthy();

	fireEvent.click(screen.getByText('miner-flat'));
	fireEvent.click(screen.getByText('miner-ctrl'));
	fireEvent.click(screen.getByText('ores'));
	fireEvent.click(screen.getByText('Unavailable'));
	expect(props.navigate.mock.calls.map(c => c[0])).toEqual(['/project/flat/253', '/project/57', '/libs']);

	fireEvent.click(screen.getByText('more-taxon'));
	expect(props.getTemplateInfo.mock.calls[0][0]).toMatchObject({ library: 'jeff.taxon', name: 'more-taxon' });
	expect(await screen.findByText('Public one')).toBeTruthy();
});

test('reorders and unlinks with the loaded revision', async () => {
	const server = fakeServer({
		'get /collections/7': () => [true, { collection: collection([flat, ctrl]) }],
		'post /collections/7/items/order': () => [true, { collection: collection([ctrl, flat], 'sha256:r2') }],
		'delete /collections/7/items': () => [true, { collection: collection([ctrl], 'sha256:r3') }],
	});
	renderView(server);
	fireEvent.click(await screen.findByLabelText('move-up-2'));
	await wait(() => expect(screen.getByTestId('collection-items').textContent.indexOf('miner-ctrl'))
		.toBeLessThan(screen.getByTestId('collection-items').textContent.indexOf('miner-flat')));
	fireEvent.click(screen.getByLabelText('unlink-1'));
	await wait(() => expect(screen.queryByText('miner-flat')).toBeNull());
	expect(server.calls[1].data).toEqual({ item_ids: [2, 1], expected_revision: 'sha256:r1' });
	expect(server.calls[2].data).toEqual({ item_ids: [1], expected_revision: 'sha256:r2' });
});

test('a stale revision reloads the collection', async () => {
	let gets = 0;
	const server = fakeServer({
		'get /collections/7': () => { gets += 1; return [true, { collection: collection(gets === 1 ? [flat, ctrl] : [ctrl, flat, ownTemplate], `sha256:g${gets}`) }]; },
		'post /collections/7/items/order': () => [false, { status: 409, data: { code: 'revision_conflict', current_revision: 'sha256:g2' }, message: 'changed' }],
	});
	renderView(server);
	fireEvent.click(await screen.findByLabelText('move-up-2'));
	expect(await screen.findByText(STALE_MESSAGE)).toBeTruthy();
	expect(await screen.findByText('ores')).toBeTruthy();
});

test('an unknown collection says so', async () => {
	renderView(fakeServer({}));
	expect(await screen.findByTestId('collection-missing')).toBeTruthy();
});

test('picker: three tabs, multiple selection, one items_add call', async () => {
	const server = fakeServer({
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
	renderView(server, {
		getPublicTemplates: ({ success }) => success({ templates: [
			{ devname: 'jeff', projects: [{ name: 'miner' }], libraries: [{ name: 'taxon', templates: ['more-taxon'] }] },
			{ devname: 'other', projects: [{ name: 'x' }], libraries: [] },
		] }),
	});
	fireEvent.click(await screen.findByLabelText('add-elements'));

	expect(await screen.findByText('Genjin · federal')).toBeTruthy();
	fireEvent.click(screen.getByLabelText('pick-p:253'));
	fireEvent.change(screen.getByTestId('picker-project-search'), { target: { value: 'ctrl' } });
	fireEvent.keyPress(screen.getByTestId('picker-project-search'), { key: 'Enter', code: 'Enter', charCode: 13 });
	fireEvent.click(await screen.findByLabelText('pick-p:57'));
	expect(server.calls.some(c => c.path === '/projects?page=1&page_size=10&q=ctrl')).toBe(true);

	fireEvent.click(screen.getByText('My libraries'));
	fireEvent.click(await screen.findByLabelText('pick-t:9'));

	fireEvent.click(screen.getByText('Public'));
	fireEvent.change(await screen.findByTestId('picker-public-filter'), { target: { value: 'jef' } });
	expect(screen.queryByText('x')).toBeNull();
	fireEvent.click(screen.getByLabelText('pick-i:jeff.taxon.more-taxon'));
	expect(screen.getByTestId('picker-count').textContent).toBe('4 selected');

	fireEvent.click(screen.getByText('Add'));
	expect(await screen.findByText('3 elements added, 1 already in the collection')).toBeTruthy();
	const adds = server.calls.filter(c => c.method === 'post' && c.path === '/collections/7/items');
	expect(adds).toHaveLength(1);
	expect(adds[0].data).toEqual({
		items: [{ project_id: 253 }, { project_id: 57 }, { template_id: 9 }, { import_path: 'jeff.taxon.more-taxon' }],
		expected_revision: 'sha256:r1',
	});
});

test('picker keeps the selection open when an element is not found', async () => {
	const server = fakeServer({
		'get /collections/7': () => [true, { collection: collection([]) }],
		'get /projects?*': () => [true, { projects: [{ id: 999, macro: { name: 'other' }, dev: 'someone' }], pagination: null }],
		'post /collections/7/items': () => [false, { status: 404, data: { code: 'item_not_found', index: 0 }, message: 'Element 0 not found' }],
	});
	renderView(server);
	fireEvent.click(await screen.findByLabelText('add-elements'));
	fireEvent.click(await screen.findByLabelText('pick-p:999'));
	fireEvent.click(screen.getByText('Add'));
	expect(await screen.findByText('Element 0 not found')).toBeTruthy();
	expect(screen.getByTestId('picker-count').textContent).toBe('1 selected');
});

test('page text follows the dark theme, and the picker marks what is already linked', async () => {
	const { ThemeProvider } = require('@material-ui/core/styles');
	const theme = require('./theme').default;
	const server = fakeServer({
		'get /collections/7': () => [true, { collection: collection([flat, publicTemplate]) }],
		'get /projects?*': () => [true, { projects: [
			{ id: 253, macro: { name: 'miner-flat' }, dev: 'federal' }, { id: 57, macro: { name: 'miner-ctrl', protocol: 'CTRL' }, dev: 'federal' },
		], pagination: null }],
	});
	render(<ThemeProvider theme={theme}>
		<CollectionView collectionId="7" libraryRequest={server.request} navigate={() => {}}
			getPublicTemplates={({ success }) => success({ templates: [
				{ devname: 'jeff', projects: [], libraries: [{ name: 'taxon', templates: ['more-taxon', 'other'] }] }] })}
			getTemplateInfo={() => {}} />
	</ThemeProvider>);
	await screen.findByText('miner-flat');
	expect(window.getComputedStyle(screen.getByTestId('collection-page')).color).toBe('rgb(244, 247, 251)');

	fireEvent.click(screen.getByLabelText('add-elements'));
	const linked = await screen.findByLabelText('pick-p:253');
	expect(linked.checked).toBe(true);
	expect(linked.disabled).toBe(true);
	expect(screen.getByText('Flat · federal · already in the collection')).toBeTruthy();
	expect(screen.getByLabelText('pick-p:57').disabled).toBe(false);
	expect(screen.getByTestId('picker-count').textContent).toBe('0 selected');

	fireEvent.click(screen.getByText('Public'));
	expect((await screen.findByLabelText('pick-i:jeff.taxon.more-taxon')).disabled).toBe(true);
	expect(screen.getByLabelText('pick-i:jeff.taxon.other').disabled).toBe(false);
});
