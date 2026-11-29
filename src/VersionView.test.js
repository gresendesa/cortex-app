import React from 'react';
import { fireEvent, render, screen, wait } from '@testing-library/react';

jest.mock('react-ace', () => {
	const React = require('react');
	const Ace = (props) => <pre data-testid={`ace-${props.name}`}>{props.value}</pre>;
	const diff = (props) => <pre data-testid="ace-diff">{props.value.join('|')}</pre>;
	return { __esModule: true, default: Ace, diff };
});
jest.mock('./uis/BuildPanel', () => () => null);
jest.mock('ace-builds/webpack-resolver', () => ({}));
jest.mock('ace-builds/src-noconflict/mode-javascript', () => ({}));
jest.mock('ace-builds/src-noconflict/theme-monokai', () => ({}));

const VersionView = require('./VersionView').default;

const version = (overrides = {}) => ({
	id: 2, name: 'antes-da-ia', description: 'antes do agente', is_default: false, author: 'ana', author_kind: 'person',
	created_at: '2026-11-29T16:20:00Z', document: { macro: { name: 'Farm', code: 'LOG("v");' }, genjin: false }, ...overrides,
});

function fakeClient({ canManage = true, getError = null } = {}) {
	return {
		get: jest.fn(() => (getError ? Promise.reject(getError) : Promise.resolve({ can_manage: canManage, version: version() }))),
		list: jest.fn(() => Promise.resolve({ can_manage: canManage, draft: { revision: 'sha256:d', differs_from_default: true }, versions: [version()] })),
		compare: jest.fn(() => Promise.resolve({
			before: { kind: 'version', name: 'antes-da-ia' }, after: { kind: 'draft' }, identical: false,
			code: { before: 'LOG("v");', after: 'LOG("ia");', changed: true }, changes: [], change_count: 0,
		})),
		restore: jest.fn(() => Promise.resolve({ unchanged: false, revision: 'sha256:new' })),
		create: jest.fn(() => Promise.resolve({})),
		setDefault: jest.fn(() => Promise.resolve({})),
	};
}

function setup(options) {
	const client = fakeClient(options);
	const navigate = jest.fn();
	const reloadDraft = jest.fn((done) => done());
	render(<VersionView projectId="7" versionId="2" client={client} getBuild={jest.fn()} getRevision={() => 'sha256:d'}
		reloadDraft={reloadDraft} navigate={navigate} />);
	return { client, navigate, reloadDraft };
}

test('shows the version read-only with the fixed band and no save/launch', async () => {
	setup();
	await wait(() => screen.getByTestId('version-band'));
	expect(screen.getByTestId('ace-version-code').textContent).toBe('LOG("v");');
	expect(screen.getByText('Comparar com rascunho')).toBeTruthy();
	expect(screen.getByText('Restaurar no rascunho')).toBeTruthy();
	expect(screen.getByText('Definir como padrão')).toBeTruthy();
	expect(screen.queryByTitle(/Launch/)).toBeNull();
	expect(screen.queryByTitle(/Save/)).toBeNull();
});

test('collaborator does not get "Definir como padrão"', async () => {
	setup({ canManage: false });
	await wait(() => screen.getByTestId('version-band'));
	expect(screen.queryByText('Definir como padrão')).toBeNull();
});

test('deleted version shows a clear error and a way back', async () => {
	const { navigate } = setup({ getError: { status: 404, data: { code: 'not_found' } } });
	await wait(() => screen.getByTestId('version-error'));
	expect(screen.getByText(/não existe ou foi excluída/)).toBeTruthy();
	fireEvent.click(screen.getByText('Voltar ao rascunho'));
	expect(navigate).toHaveBeenCalledWith('/project/flat/7');
});

test('compare opens the side by side diff', async () => {
	const { client } = setup();
	await wait(() => screen.getByTestId('version-band'));
	fireEvent.click(screen.getByText('Comparar com rascunho'));
	await wait(() => screen.getByTestId('ace-diff'));
	expect(client.compare).toHaveBeenCalledWith('7', '2', 'draft');
	expect(screen.getByTestId('ace-diff').textContent).toBe('LOG("v");|LOG("ia");');
});

test('restore offers to register the current draft first, then restores and goes back to the draft', async () => {
	const { client, navigate, reloadDraft } = setup();
	await wait(() => screen.getByTestId('version-band'));
	fireEvent.click(screen.getByText('Restaurar no rascunho'));
	expect(screen.getByTestId('register-before-restore').checked).toBe(true);
	fireEvent.click(screen.getByText('Restaurar'));
	await wait(() => expect(navigate).toHaveBeenCalledWith('/project/flat/7'));
	expect(client.create).toHaveBeenCalledWith('7', expect.objectContaining({ expectedRevision: 'sha256:d' }));
	expect(client.restore).toHaveBeenCalledWith('7', '2', 'sha256:d');
	expect(client.create.mock.invocationCallOrder[0]).toBeLessThan(client.restore.mock.invocationCallOrder[0]);
	expect(reloadDraft).toHaveBeenCalled();
});

test('restore without registering skips the extra version', async () => {
	const { client } = setup();
	await wait(() => screen.getByTestId('version-band'));
	fireEvent.click(screen.getByText('Restaurar no rascunho'));
	fireEvent.click(screen.getByTestId('register-before-restore'));
	fireEvent.click(screen.getByText('Restaurar'));
	await wait(() => expect(client.restore).toHaveBeenCalled());
	expect(client.create).not.toHaveBeenCalled();
});
