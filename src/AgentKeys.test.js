import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import AgentKeys from './AgentKeys';

function apiFactory() {
  return {
    getAgentKeys: ({ success }) => success({ credentials: [] }),
    createAgentKey: ({ success }) => success({
      id: 'key-1', name: 'My MCP client', prefix: 'rmcp_12345678', active: true,
      scopes: ['projects:read'], created_at: '2026-09-13T12:00:00Z', expires_at: '2026-12-12T12:00:00Z',
      last_used_at: null, revoked_at: null, token: 'one-time-test-token'
    }),
    revokeAgentKey: ({ success }) => success({ revoked_at: '2026-09-13T12:01:00Z' }),
    rotateAgentKey: ({ success }) => success({
      id: 'key-2', name: 'Federal client', prefix: 'rmcp_87654321', active: true,
      scopes: ['projects:read'], created_at: '2026-09-13T12:01:00Z', expires_at: '2026-12-12T12:01:00Z',
      last_used_at: null, revoked_at: null, token: 'rotated-one-time-token'
    })
  };
}

test('shows a newly issued secret once and hides it after acknowledgement', async () => {
  render(<AgentKeys token="django-test-token" serverFactory={apiFactory} />);
  expect(await screen.findByText('No MCP keys yet.')).toBeTruthy();
  fireEvent.click(screen.getByText('Generate'));
  expect(screen.getByTestId('one-time-secret').textContent).toContain('one-time-test-token');
  fireEvent.click(screen.getByText('I stored it securely'));
  expect(screen.queryByText('one-time-test-token')).toBeNull();
  expect(screen.getByText('My MCP client')).toBeTruthy();
});

test('requires explicit confirmation before revoking', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const api = apiFactory();
  api.getAgentKeys = ({ success }) => success({ credentials: [{
    id: 'key-1', name: 'Federal client', prefix: 'rmcp_12345678', active: true,
    scopes: [], created_at: '2026-09-13T12:00:00Z', expires_at: '2026-12-12T12:00:00Z', last_used_at: null
  }] });
  render(<AgentKeys token="django-test-token" serverFactory={() => api} />);
  expect(await screen.findByText('Federal client')).toBeTruthy();
  fireEvent.click(screen.getByText('Revoke'));
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('Revoked or expired')).toBeTruthy();
  confirm.mockRestore();
});
