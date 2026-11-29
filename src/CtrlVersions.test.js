import React from 'react';
import { fireEvent, render, screen, wait } from '@testing-library/react';

jest.mock('react-ace', () => {
	const React = require('react');
	const Ace = (props) => <pre data-testid={`ace-${props.name}`} data-readonly={String(!!props.readOnly)}>{props.value}</pre>;
	const diff = (props) => <pre data-testid="ace-diff">{props.value.join('|')}</pre>;
	return { __esModule: true, default: Ace, diff };
});
jest.mock('./uis/BuildPanel', () => () => null);
jest.mock('./aceResolver', () => ({}));
jest.mock('ace-builds/src-noconflict/mode-javascript', () => ({}));
jest.mock('ace-builds/src-noconflict/theme-monokai', () => ({}));

const CtrlVersions = require('./CtrlVersions').default;
const { ctrlTree } = require('./CtrlVersions');

const macro = {
	name: 'Farm', protocol: 'CTRL',
	tasks: [{
		name: 'colher', triggers: {
			opening: [{ name: 'abrir', action: 'LOG("abre");', events: [], active: true }],
			main: [{ name: 'repetir', action: 'LOG("loop");', events: [{}, {}], active: false }],
			ending: [],
		},
	}],
	dependencies: [{ dev: 'Ana', project: 'Lib', taskName: 'util' }],
};

const summary = { id: 5, name: 'antes-da-ia', author: 'Federal', author_kind: 'agent', created_at: '2026-11-29T16:00:00Z' };

function fakeClient({ versions = [summary] } = {}) {
	return {
		list: jest.fn(() => Promise.resolve({ can_manage: true, draft: {}, versions })),
		get: jest.fn(() => Promise.resolve({ can_manage: true, version: { ...summary, document: { macro, genjin: false } } })),
		compare: jest.fn(() => Promise.resolve({
			before: { kind: 'version', name: 'antes-da-ia' }, after: { kind: 'draft' }, identical: false,
			code: { before: '', after: '', changed: false },
			changes: [{ op: 'replace', path: '/macro/tasks/0/triggers/main/0/action', before: 'a', after: 'b' }], change_count: 1,
		})),
		create: jest.fn(), restore: jest.fn(), setDefault: jest.fn(), update: jest.fn(), remove: jest.fn(),
	};
}

test('ctrlTree groups triggers by task and section with code-search paths', () => {
	const tree = ctrlTree(macro);
	expect(tree).toHaveLength(1);
	expect(tree[0].sections.map(section => section.label)).toEqual(['before', 'loop']);
	expect(tree[0].sections[1].triggers[0]).toMatchObject({
		name: 'repetir', path: '/macro/tasks/0/triggers/main/0/action', action: 'LOG("loop");', active: false, events: 2,
	});
	expect(ctrlTree({})).toEqual([]);
});

test('navigates a ctrl version read-only and compares with the draft', async () => {
	const client = fakeClient();
	render(<CtrlVersions open projectId={7} client={client} onClose={jest.fn()} />);
	await wait(() => screen.getByText('antes-da-ia'));
	fireEvent.click(screen.getByText('antes-da-ia'));
	await wait(() => screen.getByText('colher'));
	expect(client.get).toHaveBeenCalledWith(7, 5);
	expect(screen.getByTestId('ctrl-version-dependencies').textContent).toContain('Ana • Lib • util');
	fireEvent.click(screen.getByText('repetir'));
	const editor = screen.getByTestId('ace-ctrl-version-action');
	expect(editor.textContent).toBe('LOG("loop");');
	expect(editor.getAttribute('data-readonly')).toBe('true');
	expect(screen.queryByText(/Restaurar/)).toBeNull();
	expect(screen.queryByText(/padrão/)).toBeNull();
	expect(screen.queryByText(/Registrar/)).toBeNull();
	fireEvent.click(screen.getByText('Comparar com rascunho'));
	await wait(() => screen.getByTestId('compare-changes'));
	expect(client.compare).toHaveBeenCalledWith(7, 5, 'draft');
	expect(client.create).not.toHaveBeenCalled();
	expect(client.restore).not.toHaveBeenCalled();
	expect(client.setDefault).not.toHaveBeenCalled();
});

test('explains that ctrl restore points come from the agent when there are none', async () => {
	render(<CtrlVersions open projectId={7} client={fakeClient({ versions: [] })} onClose={jest.fn()} />);
	await wait(() => screen.getByTestId('ctrl-versions-empty'));
	expect(screen.getByTestId('ctrl-versions-empty').textContent).toContain('MCP');
});

test('renders nothing while closed', () => {
	const client = fakeClient();
	const { container } = render(<CtrlVersions open={false} projectId={7} client={client} onClose={jest.fn()} />);
	expect(container.innerHTML).toBe('');
	expect(client.list).not.toHaveBeenCalled();
});
