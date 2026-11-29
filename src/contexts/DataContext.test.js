import React from 'react';
import { act, render } from '@testing-library/react';
import DataContextProvider from './DataContext';

const loaded = {
	id: 7, genjin: true, dev: 'Federal', revision: 'sha256:loaded',
	macro: { name: 'Farm', protocol: 'NONE', type: 'Main', code: 'LOG(1);', csid: 'farm', description: '' }
};

function mount(server) {
	const ref = React.createRef();
	render(<DataContextProvider ref={ref}><div /></DataContextProvider>);
	const ctx = ref.current;
	ctx.serverFactory = () => server;
	ctx.navigateTo = jest.fn();
	ctx.reloadPage = jest.fn();
	act(() => { ctx.setState({ token: 'tkn', macros: [{ ...loaded, macro: { ...loaded.macro } }] }); });
	return ctx;
}

function fakeServer(outcomes) {
	const calls = [];
	return {
		calls,
		created: [],
		updateMacro(args) {
			calls.push(args);
			const next = outcomes.shift();
			if (next.ok) args.success(next.body); else args.error(next.body.detail, { status: next.status, data: next.body });
		},
		createMacro(args) { this.created.push(args); args.success({ detail: 'ok', pk: 99 }); }
	};
}

const edited = { ...loaded.macro, code: 'LOG(2);' };
const conflictBody = { code: 'revision_conflict', current_revision: 'sha256:newer', modified_at: '2026-11-28T12:00:00+00:00', detail: 'changed' };

test('sends the loaded revision and stores the one returned by the save', () => {
	const server = fakeServer([{ ok: true, body: { detail: 'ok', revision: 'sha256:saved' } }, { ok: true, body: { detail: 'ok', revision: 'sha256:saved2' } }]);
	const ctx = mount(server);
	const success = jest.fn();

	act(() => { ctx.saveMacro({ id: 7, macro: edited, genjin: true, success }); });
	expect(server.calls[0].expectedRevision).toBe('sha256:loaded');
	expect(server.calls[0].overwriteRevision).toBeNull();
	expect(success).toHaveBeenCalled();
	expect(ctx.state.macros[0].revision).toBe('sha256:saved');
	expect(ctx.state.macros[0].macro.code).toBe('LOG(2);');

	act(() => { ctx.saveMacro({ id: 7, macro: edited, genjin: true }); });
	expect(server.calls[1].expectedRevision).toBe('sha256:saved');
});

test('a conflict keeps the cached project unsaved and opens the dialog', () => {
	const server = fakeServer([{ ok: false, status: 409, body: conflictBody }]);
	const ctx = mount(server);
	const error = jest.fn();

	act(() => { ctx.saveMacro({ id: 7, macro: edited, genjin: true, launch: true, error }); });

	expect(error).toHaveBeenCalledWith('Not saved: this project changed');
	expect(ctx.state.macros[0].macro.code).toBe('LOG(1);');
	expect(ctx.state.macros[0].revision).toBe('sha256:loaded');
	expect(ctx.state.saveConflict.status).toBe(409);
	expect(ctx.state.saveConflict.launch).toBe(true);
});

test('overwrite resends with the revision seen in the conflict', () => {
	const server = fakeServer([
		{ ok: false, status: 409, body: conflictBody },
		{ ok: true, body: { detail: 'ok', revision: 'sha256:mine' } }
	]);
	const ctx = mount(server);
	const success = jest.fn();
	act(() => { ctx.saveMacro({ id: 7, macro: edited, genjin: true, launch: false, success }); });

	act(() => { ctx.overwriteAfterConflict(); });

	expect(server.calls[1].overwriteRevision).toBe('sha256:newer');
	expect(server.calls[1].macro.code).toBe('LOG(2);');
	expect(success).toHaveBeenCalled();
	expect(ctx.state.saveConflict).toBeNull();
	expect(ctx.state.macros[0].revision).toBe('sha256:mine');
});

test('an overwrite beaten by a third change shows a new conflict', () => {
	const third = { ...conflictBody, current_revision: 'sha256:third' };
	const server = fakeServer([{ ok: false, status: 409, body: conflictBody }, { ok: false, status: 409, body: third }]);
	const ctx = mount(server);
	act(() => { ctx.saveMacro({ id: 7, macro: edited, genjin: true }); });
	act(() => { ctx.overwriteAfterConflict(); });
	expect(ctx.state.saveConflict.data.current_revision).toBe('sha256:third');
	expect(ctx.state.macros[0].macro.code).toBe('LOG(1);');
});

test('save as new creates an owned copy with the local content and opens it', () => {
	const server = fakeServer([{ ok: false, status: 409, body: conflictBody }]);
	const ctx = mount(server);
	act(() => { ctx.saveMacro({ id: 7, macro: edited, genjin: null }); });

	act(() => { ctx.saveAsNewAfterConflict(); });

	expect(server.created[0].macro.name).toBe('Farm-copy');
	expect(server.created[0].macro.code).toBe('LOG(2);');
	expect(server.created[0].genjin).toBe(true);
	expect(ctx.navigateTo).toHaveBeenCalledWith('/project/flat/99');
	expect(ctx.state.macros[0].macro.code).toBe('LOG(1);');
});

test('a 428 opens the reload dialog and reload refreshes the page', () => {
	const server = fakeServer([{ ok: false, status: 428, body: { code: 'revision_required', detail: 'stale' } }]);
	const ctx = mount(server);
	const error = jest.fn();
	act(() => { ctx.saveMacro({ id: 7, macro: edited, error }); });
	expect(error).toHaveBeenCalledWith('Not saved: reload required');
	expect(ctx.state.saveConflict.status).toBe(428);
	act(() => { ctx.reloadAfterConflict(); });
	expect(ctx.reloadPage).toHaveBeenCalled();
});

test('a save whose launch failed still advances the revision', () => {
	const server = fakeServer([{ ok: false, status: 422, body: { detail: 'not launched', revision: 'sha256:saved' } }]);
	const ctx = mount(server);
	const error = jest.fn();
	act(() => { ctx.saveMacro({ id: 7, macro: edited, launch: true, error }); });
	expect(error).toHaveBeenCalledWith('not launched');
	expect(ctx.state.saveConflict).toBeNull();
	expect(ctx.state.macros[0].revision).toBe('sha256:saved');
});
