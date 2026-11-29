import React from 'react';
import { render, wait } from '@testing-library/react';

// CRA usa resetMocks: implementações simples em vez de jest.fn().
jest.mock('mermaid', () => {
  const calls = { initialize: 0, render: [], fail: false };
  return {
    __esModule: true,
    calls,
    default: {
      initialize: () => { calls.initialize += 1; },
      render: (id, source) => {
        if (calls.fail) { calls.fail = false; throw new Error('bad'); }
        calls.render.push(source);
        return `<svg data-source="${source}"></svg>`;
      },
    },
  };
});

const MermaidBlock = require('./MermaidBlock').default;
const { calls } = require('mermaid');

test('loads mermaid on demand, once, and renders the diagram', async () => {
  const { container } = render(<MermaidBlock source="graph TD; A-->B" />);
  await wait(() => expect(container.querySelector('svg')).toBeTruthy());
  render(<MermaidBlock source="graph TD; B-->C" />);
  await wait(() => expect(calls.render).toHaveLength(2));
  expect(calls.initialize).toBe(1);
  expect(container.querySelector('svg').getAttribute('data-source')).toBe('graph TD; A-->B');
});

test('shows an error when mermaid cannot render', async () => {
  calls.fail = true;
  const { findByText } = render(<MermaidBlock source="nope" />);
  expect(await findByText('Erro ao renderizar diagrama Mermaid.')).toBeTruthy();
});
