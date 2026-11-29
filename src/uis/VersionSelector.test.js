import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ManageVersionsDrawer, RegisterVersionDialog, VersionSelector } from './VersionSelector';

const data = (overrides = {}) => ({
	can_manage: true,
	draft: { revision: 'sha256:d', differs_from_default: true },
	versions: [
		{ id: 2, name: 'antes-da-ia', description: '', author: 'ana', author_kind: 'person', is_default: false, created_at: '2026-11-29T16:20:00Z' },
		{ id: 1, name: 'inicial', description: '', author: null, author_kind: 'system', is_default: true, created_at: '2026-11-29T10:00:00Z' },
	],
	...overrides,
});

test('shows draft with the differs indicator and lists versions newest first with the default star', () => {
	const onOpen = jest.fn();
	render(<VersionSelector data={data()} onOpen={onOpen} onRegister={jest.fn()} onManage={jest.fn()} />);
	expect(screen.getByTestId('version-selector').textContent).toMatch(/Rascunho/);
	expect(screen.getByTestId('draft-differs')).toBeTruthy();
	fireEvent.click(screen.getByTestId('version-selector'));
	expect(screen.getByText('★ inicial')).toBeTruthy();
	expect(screen.getByText(/migração/)).toBeTruthy();
	expect(screen.getByText('Gerenciar versões…')).toBeTruthy();
	fireEvent.click(screen.getByTestId('version-item-2'));
	expect(onOpen).toHaveBeenCalledWith(2);
});

test('collaborator does not see manage and the open version is the label', () => {
	render(<VersionSelector data={data({ can_manage: false })} openVersionId={2} onOpen={jest.fn()} onRegister={jest.fn()} onManage={jest.fn()} />);
	expect(screen.getByTestId('version-selector').textContent).toMatch(/antes-da-ia/);
	expect(screen.queryByTestId('draft-differs')).toBeNull();
	fireEvent.click(screen.getByTestId('version-selector'));
	expect(screen.queryByText('Gerenciar versões…')).toBeNull();
	expect(screen.getByText('Registrar versão do rascunho…')).toBeTruthy();
});

test('register dialog becomes "Salvar e registrar" with unsaved changes and validates the name', () => {
	const onConfirm = jest.fn();
	render(<RegisterVersionDialog open dirty defaultName="29-11-16h20" onConfirm={onConfirm} onClose={jest.fn()} />);
	expect(screen.getByTestId('register-dirty')).toBeTruthy();
	const button = screen.getByText('Salvar e registrar').closest('button');
	fireEvent.change(screen.getByTestId('version-name'), { target: { value: '   ' } });
	expect(button.disabled).toBe(true);
	fireEvent.change(screen.getByTestId('version-name'), { target: { value: 'antes-da-ia' } });
	fireEvent.click(button);
	expect(onConfirm).toHaveBeenCalledWith({ name: 'antes-da-ia', description: '' });
});

test('manage drawer cannot delete the default version', () => {
	const onDelete = jest.fn();
	render(<ManageVersionsDrawer open data={data()} onUpdate={jest.fn()} onDelete={onDelete} onClose={jest.fn()} />);
	expect(screen.getByTestId('delete-1').disabled).toBe(true);
	fireEvent.click(screen.getByTestId('delete-2'));
	expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }));
});

test('manage drawer sets another version as default, but not the current default', () => {
	const onSetDefault = jest.fn();
	render(<ManageVersionsDrawer open data={data()} onUpdate={jest.fn()} onDelete={jest.fn()} onSetDefault={onSetDefault} onClose={jest.fn()} />);
	expect(screen.queryByTestId('set-default-1')).toBeNull();
	fireEvent.click(screen.getByTestId('set-default-2'));
	expect(onSetDefault).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }));
});
