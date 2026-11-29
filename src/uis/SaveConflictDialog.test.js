import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import SaveConflictDialog from './SaveConflictDialog';

const conflict409 = {
	id: 7, status: 409, launch: false,
	macro: { name: 'Farm', protocol: 'NONE', code: 'LOG(1);' },
	data: { code: 'revision_conflict', current_revision: 'sha256:new', modified_at: '2026-11-28T12:00:00+00:00' }
};

function setup(conflict, overrides = {}) {
	const handlers = {
		onOverwrite: jest.fn(), onSaveAsNew: jest.fn(), onReload: jest.fn(), onClose: jest.fn(),
		confirmDiscard: jest.fn(() => true), ...overrides
	};
	render(<SaveConflictDialog conflict={conflict} {...handlers} />);
	return handlers;
}

test('renders nothing without a conflict', () => {
	const { container } = render(<SaveConflictDialog conflict={null} />);
	expect(container.innerHTML).toBe('');
});

test('overwrite stays disabled until the exact project name is typed', () => {
	const h = setup(conflict409);
	const overwrite = screen.getByText('Overwrite').closest('button');
	expect(overwrite.disabled).toBe(true);

	fireEvent.change(screen.getByTestId('save-conflict-confirmation'), { target: { value: 'farm' } });
	expect(overwrite.disabled).toBe(true);
	fireEvent.click(overwrite);
	expect(h.onOverwrite).not.toHaveBeenCalled();

	fireEvent.change(screen.getByTestId('save-conflict-confirmation'), { target: { value: 'Farm' } });
	expect(overwrite.disabled).toBe(false);
	fireEvent.click(overwrite);
	expect(h.onOverwrite).toHaveBeenCalledTimes(1);
});

test('submitting the form with a wrong phrase does not overwrite', () => {
	const h = setup(conflict409);
	const input = screen.getByTestId('save-conflict-confirmation');
	fireEvent.change(input, { target: { value: 'Far' } });
	fireEvent.submit(input.closest('form'));
	expect(h.onOverwrite).not.toHaveBeenCalled();
});

test('offers saving as a copy', () => {
	const h = setup(conflict409);
	fireEvent.click(screen.getByText('Save as Farm-copy'));
	expect(h.onSaveAsNew).toHaveBeenCalledTimes(1);
});

test('reload asks before discarding local changes', () => {
	const declined = setup(conflict409, { confirmDiscard: jest.fn(() => false) });
	fireEvent.click(screen.getByText('Discard and reload'));
	expect(declined.confirmDiscard).toHaveBeenCalled();
	expect(declined.onReload).not.toHaveBeenCalled();
});

test('reload proceeds once discarding is confirmed', () => {
	const h = setup(conflict409);
	fireEvent.click(screen.getByText('Discard and reload'));
	expect(h.onReload).toHaveBeenCalledTimes(1);
});

test('mentions that a Save+Launch conflict launched nothing', () => {
	setup({ ...conflict409, launch: true });
	expect(screen.getByTestId('save-conflict-message').textContent).toContain('nothing was launched');
});

test('a 428 only offers reloading', () => {
	const h = setup({ ...conflict409, status: 428, data: { code: 'revision_required' } });
	expect(screen.getByText('Reload required')).toBeTruthy();
	expect(screen.queryByText('Overwrite')).toBeNull();
	fireEvent.click(screen.getByText('Reload'));
	expect(h.onReload).toHaveBeenCalledTimes(1);
});

test('wrongEditor redirects a project opened in the other editor', () => {
	const { wrongEditor } = require('../saveConflict');
	const ctrl = { id: 1, macro: { protocol: 'CTRL', tasks: [] } };
	const flat = { id: 2, macro: { protocol: 'NONE', code: '' } };
	expect(wrongEditor(flat, true)).toBe(true);
	expect(wrongEditor(ctrl, false)).toBe(true);
	expect(wrongEditor(flat, false)).toBe(false);
	expect(wrongEditor(ctrl, true)).toBe(false);
	expect(wrongEditor(undefined, true)).toBe(false);
});

test('editor routes match numeric project URLs', () => {
	const { matchPath } = require('react-router');
	const { PROJECT_ROUTES } = require('../saveConflict');
	const match = (url, path, exact = false) => matchPath(url, { path, exact });
	expect(match('/project/flat/2179', PROJECT_ROUTES.flat).params.id).toBe('2179');
	expect(match('/project/2180', PROJECT_ROUTES.ctrl, true).params.id).toBe('2180');
	expect(match('/project/genjin/2125', PROJECT_ROUTES.genjin).params.id).toBe('2125');
	expect(match('/project/genjin/2125', PROJECT_ROUTES.ctrl, true)).toBeNull();
	expect(match('/project/flat/abc', PROJECT_ROUTES.flat)).toBeNull();
});
