import React from 'react';
import { fireEvent, render, screen, wait, within } from '@testing-library/react';
import Collections, { STALE_MESSAGE } from './Collections';

const summary = (id, name, extra = {}) => ({
	id, name, description: '', position: id, item_count: 0, revision: `sha256:${name}`, ...extra,
});

// Fake libraryRequest: `routes` maps "METHOD path" to a handler (data) => [ok, body].
function fakeServer(routes) {
	const calls = [];
	const request = ({ method, path, data, success, error }) => {
		calls.push({ method, path, data });
		const handler = routes[`${method} ${path}`];
		if (!handler) { error({ status: 404, data: { code: 'not_found' }, message: 'not found' }); return; }
		const [ok, body] = handler(data);
		Promise.resolve().then(() => (ok ? success(body) : error(body)));
	};
	return { calls, request };
}

test('lists, creates and opens collections', async () => {
	const navigate = jest.fn();
	const server = fakeServer({
		'get /collections': () => [true, { collections: [summary(1, 'miner', { item_count: 3 })] }],
		'post /collections': (data) => [true, { collection: summary(2, data.name) }],
	});
	render(<Collections libraryRequest={server.request} navigate={navigate} />);
	expect(await screen.findByText('miner')).toBeTruthy();
	expect(screen.getByText('3 elements')).toBeTruthy();

	fireEvent.click(screen.getByLabelText('create-collection'));
	fireEvent.change(screen.getByTestId('collection-name'), { target: { value: ' farm ' } });
	fireEvent.click(screen.getByText('Create'));
	expect(await screen.findByText('farm')).toBeTruthy();
	expect(server.calls[1]).toEqual({ method: 'post', path: '/collections', data: { name: 'farm', description: '' } });

	fireEvent.click(screen.getByText('miner'));
	expect(navigate).toHaveBeenCalledWith('/collections/1');
});

test('renames with the loaded revision and keeps the dialog open when the name is taken', async () => {
	let taken = true;
	const server = fakeServer({
		'get /collections': () => [true, { collections: [summary(1, 'miner')] }],
		'patch /collections/1': (data) => (taken
			? [false, { status: 409, data: { code: 'name_taken', detail: 'You already have a collection with this name.' },
				message: 'You already have a collection with this name.' }]
			: [true, { collection: summary(1, data.name, { revision: 'sha256:r2' }) }]),
	});
	render(<Collections libraryRequest={server.request} navigate={() => {}} />);
	fireEvent.click(await screen.findByLabelText('edit-miner'));
	fireEvent.change(screen.getByTestId('collection-name'), { target: { value: 'mine' } });
	fireEvent.click(screen.getByText('Save'));
	expect(await screen.findByText('You already have a collection with this name.')).toBeTruthy();
	expect(screen.getByTestId('collection-name')).toBeTruthy();

	taken = false;
	fireEvent.click(screen.getByText('Save'));
	expect(await screen.findByText('mine')).toBeTruthy();
	expect(server.calls[2].data).toEqual({ name: 'mine', description: '', expected_revision: 'sha256:miner' });
});

test('moves a collection up', async () => {
	const server = fakeServer({
		'get /collections': () => [true, { collections: [summary(1, 'a'), summary(2, 'b')] }],
		'post /collections/order': () => [true, { detail: 'ok' }],
	});
	render(<Collections libraryRequest={server.request} navigate={() => {}} />);
	await screen.findByText('b');
	expect(screen.getByLabelText('move-up-a').disabled).toBe(true);
	fireEvent.click(screen.getByLabelText('move-up-b'));
	await wait(() => {
		const names = within(screen.getByTestId('collection-list')).getAllByText(/^[ab]$/).map(n => n.textContent);
		expect(names).toEqual(['b', 'a']);
	});
	expect(server.calls[1].data).toEqual({ collections: [2, 1] });
});

test('a stale list (order_conflict) reloads instead of overwriting', async () => {
	let lists = 0;
	const server = fakeServer({
		'get /collections': () => { lists += 1; return [true, { collections: lists === 1
			? [summary(1, 'a'), summary(2, 'b')]
			: [summary(1, 'a'), summary(2, 'b'), summary(3, 'c')] }]; },
		'post /collections/order': () => [false, { status: 409, data: { code: 'order_conflict' }, message: 'changed' }],
	});
	render(<Collections libraryRequest={server.request} navigate={() => {}} />);
	fireEvent.click(await screen.findByLabelText('move-up-b'));
	expect(await screen.findByText(STALE_MESSAGE)).toBeTruthy();
	expect(await screen.findByText('c')).toBeTruthy();
	expect(lists).toBe(2);
});

test('deleting says projects and templates are kept, and a stale revision reloads', async () => {
	let stale = true;
	let lists = 0;
	const server = fakeServer({
		'get /collections': () => { lists += 1; return [true, { collections: [summary(1, 'teste-duas-colecoes')] }]; },
		'delete /collections/1': () => (stale
			? [false, { status: 409, data: { code: 'revision_conflict', current_revision: 'sha256:x' }, message: 'changed' }]
			: [true, { detail: 'ok' }]),
	});
	render(<Collections libraryRequest={server.request} navigate={() => {}} />);
	fireEvent.click(await screen.findByLabelText('delete-teste-duas-colecoes'));
	expect(screen.getByTestId('collection-delete-text').textContent).toMatch(/projects and templates in it are not deleted/);
	fireEvent.click(screen.getByText('Delete collection'));
	expect(await screen.findByText(STALE_MESSAGE)).toBeTruthy();
	await wait(() => expect(lists).toBe(2));

	stale = false;
	fireEvent.click(screen.getByLabelText('delete-teste-duas-colecoes'));
	fireEvent.click(screen.getByText('Delete collection'));
	await wait(() => expect(screen.queryByLabelText('delete-teste-duas-colecoes')).toBeNull());
	expect(server.calls.filter(c => c.method === 'delete').map(c => c.data))
		.toEqual([{ expected_revision: 'sha256:teste-duas-colecoes' }, { expected_revision: 'sha256:teste-duas-colecoes' }]);
});

test('with the app (dark) theme, title and names use the theme text color, and actions have room', async () => {
	const { ThemeProvider } = require('@material-ui/core/styles');
	const theme = require('./theme').default;
	const server = fakeServer({ 'get /collections': () => [true, { collections: [summary(1, 'miner', { description: 'ores' })] }] });
	render(<ThemeProvider theme={theme}><Collections libraryRequest={server.request} navigate={() => {}} /></ThemeProvider>);
	const name = await screen.findByText('miner');
	expect(window.getComputedStyle(screen.getByTestId('collections-page')).color).toBe('rgb(244, 247, 251)');
	expect(window.getComputedStyle(name).color).not.toBe('rgba(0, 0, 0, 0.87)');
	expect(name.closest('li').querySelector('[role="button"], div').style.paddingRight || name.closest('[style]').style.paddingRight).toBe('160px');
});
