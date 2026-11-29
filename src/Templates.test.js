import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Templates from './Templates';

// The Ace editor does not load under Jest; the save flow is driven through Templates.
jest.mock('./uis/TemplateEditor', () => () => null);

const library = {
	id: 3, name: 'kit', description: '', visible: false, position: 0, revision: 'sha256:lib',
	templates: [
		{ id: 9, library: 3, name: 'a', description: '', position: 0, revision: 'sha256:a1' },
		{ id: 10, library: 3, name: 'b', description: '', position: 1, revision: 'sha256:b1' },
	],
};

function server(handlers) {
	const calls = [];
	const request = (options) => {
		calls.push(options);
		const key = `${options.method} ${options.path}`;
		const handler = handlers[key] || handlers[options.method];
		Promise.resolve().then(() => handler ? handler(options) : options.success({}));
	};
	return { calls, request };
}

async function mount(handlers) {
	const srv = server({ 'get /libraries': ({ success }) => success({ libraries: [library] }), ...handlers });
	const ref = React.createRef();
	await act(async () => { render(<Templates ref={ref} libraryRequest={srv.request} />); });
	return { ...srv, view: ref.current };
}

const draft = { id: 9, name: 'a', description: '', code: 'MINE();', revision: 'sha256:a1' };

test('loads library summaries from the granular API', async () => {
	const { calls } = await mount({});
	expect(calls[0]).toMatchObject({ method: 'get', path: '/libraries' });
	expect(screen.getByText('kit')).toBeTruthy();
});

test('a template save sends only that template and updates only its summary', async () => {
	const saved = { ...draft, revision: 'sha256:a2' };
	const { calls, view } = await mount({ patch: ({ success }) => success({ template: saved }) });
	let result;
	await act(async () => { result = await view.saveTemplate(library, draft); });
	expect(result).toEqual(saved);
	const patch = calls.find(c => c.method === 'patch');
	expect(patch.path).toBe('/libraries/3/templates/9');
	expect(patch.data).toEqual({ name: 'a', description: '', code: 'MINE();', expected_revision: 'sha256:a1' });
	const [ns] = view.state.namespaces;
	expect(ns.templates.map(t => t.revision)).toEqual(['sha256:a2', 'sha256:b1']);
	expect(ns.templates[0].code).toBeUndefined();
});

test('a conflict opens the dialog; overwrite needs the name and uses the current revision', async () => {
	let attempt = 0;
	const onResolved = jest.fn();
	const { calls, view } = await mount({
		patch: ({ data, success, error }) => {
			attempt += 1;
			if (attempt === 1) {
				error({ status: 409, data: { code: 'revision_conflict', current_revision: 'sha256:a9', modified_at: '2026-11-28T12:00:00Z' } });
			} else {
				success({ template: { ...draft, revision: 'sha256:a10' } });
			}
		},
	});
	let result;
	await act(async () => { result = await view.saveTemplate(library, draft, onResolved); });
	expect(result).toBeNull();
	expect(screen.getByText('This template changed')).toBeTruthy();
	expect(screen.queryByText(/Save as/)).toBeNull();
	expect(screen.getByText(/not kept anywhere/)).toBeTruthy();

	const overwrite = screen.getByText('Overwrite').closest('button');
	expect(overwrite.disabled).toBe(true);
	fireEvent.change(screen.getByTestId('save-conflict-confirmation'), { target: { value: 'a' } });
	await act(async () => { fireEvent.click(screen.getByText('Overwrite')); });

	const patches = calls.filter(c => c.method === 'patch');
	expect(patches[1].data).toEqual({ name: 'a', description: '', code: 'MINE();', overwrite_revision: 'sha256:a9' });
	expect(onResolved).toHaveBeenCalledWith(expect.objectContaining({ revision: 'sha256:a10' }));
	expect(screen.queryByText('This template changed')).toBeNull();
});

test('reload after a conflict fetches the server version and discards the draft', async () => {
	const server = { id: 9, name: 'a', description: '', code: 'THEIRS();', revision: 'sha256:a9' };
	const onResolved = jest.fn();
	const { view } = await mount({
		patch: ({ error }) => error({ status: 409, data: { code: 'revision_conflict', current_revision: 'sha256:a9' } }),
		'get /libraries/3/templates/9': ({ success }) => success({ template: server }),
	});
	window.confirm = jest.fn(() => true);
	await act(async () => { await view.saveTemplate(library, draft, onResolved); });
	await act(async () => { fireEvent.click(screen.getByText('Discard and reload')); });
	expect(onResolved).toHaveBeenCalledWith(server);
});

test('a stale editor (428) asks to reload and writes nothing else', async () => {
	const { calls, view } = await mount({
		patch: ({ error }) => error({ status: 428, data: { code: 'revision_required' } }),
	});
	await act(async () => { await view.saveTemplate(library, draft); });
	expect(screen.getByText('Reload required')).toBeTruthy();
	expect(calls.filter(c => c.method === 'patch')).toHaveLength(1);
});

test('reordering sends ids only', async () => {
	const { calls, view } = await mount({});
	await act(async () => { await view.moveTemplateUp(library, library.templates[1]); });
	expect(calls.find(c => c.method === 'post').data).toEqual({ templates: [10, 9] });
	expect(view.state.namespaces[0].templates.map(t => t.name)).toEqual(['b', 'a']);
});
