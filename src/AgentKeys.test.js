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

test('shows at most three keys per page', async () => {
  const api = apiFactory();
  api.getAgentKeys = ({ success }) => success({ credentials: [1, 2, 3, 4].map(id => ({
    id: `key-${id}`, name: `Client ${id}`, prefix: `rmcp_${id}`, active: true, scopes: ['projects:read'],
    created_at: '2026-09-13T12:00:00Z', expires_at: '2026-12-12T12:00:00Z', last_used_at: null
  })) });
  render(<AgentKeys token="django-test-token" serverFactory={() => api} />);
  expect(await screen.findByText('Client 1')).toBeTruthy();
  expect(screen.getByText('Client 3')).toBeTruthy();
  expect(screen.queryByText('Client 4')).toBeNull();
  fireEvent.click(screen.getByText('Next'));
  expect(await screen.findByText('Client 4')).toBeTruthy();
});

test('publishes the dedicated production MCP endpoint', async () => {
  render(<AgentKeys token="django-test-token" serverFactory={apiFactory} />);
  expect(await screen.findByText('No MCP keys yet.')).toBeTruthy();
  expect(screen.getByText('https://mcp.macrosoft.website/mcp')).toBeTruthy();
  expect(screen.getByLabelText('MCP client configuration').textContent).toContain('https://mcp.macrosoft.website/mcp');
});

test('the default-version scope is opt-in when creating a key', async () => {
  const api = apiFactory();
  const requested = [];
  const create = api.createAgentKey;
  api.createAgentKey = options => {
    requested.push(options.scopes);
    create({ ...options, success: response => options.success({ ...response, id: `key-${requested.length}` }) });
  };
  render(<AgentKeys token="django-test-token" serverFactory={() => api} />);
  expect(await screen.findByText('No MCP keys yet.')).toBeTruthy();
  const optIn = screen.getByLabelText('projects:versions:default');
  expect(optIn.checked).toBe(false);
  fireEvent.click(screen.getByText('Generate'));
  fireEvent.click(screen.getByText('I stored it securely'));
  fireEvent.click(optIn);
  fireEvent.click(screen.getByText('Generate'));
  expect(requested[0]).not.toContain('projects:versions:default');
  expect(requested[0]).toContain('projects:publish');
  expect(requested[1]).toContain('projects:versions:default');
});

test('collection scopes are checked by default on a new key (B-036)', async () => {
  const api = apiFactory();
  const requested = [];
  const create = api.createAgentKey;
  api.createAgentKey = options => { requested.push(options.scopes); create(options); };
  render(<AgentKeys token="django-test-token" serverFactory={() => api} />);
  expect(await screen.findByText('No MCP keys yet.')).toBeTruthy();
  expect(screen.getByLabelText('collections:read').checked).toBe(true);
  expect(screen.getByLabelText('collections:write').checked).toBe(true);
  fireEvent.click(screen.getByText('Generate'));
  expect(requested[0]).toEqual(expect.arrayContaining(['collections:read', 'collections:write']));
});
