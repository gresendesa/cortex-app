import React, { useEffect, useRef, useState } from 'react';

// B-031: mermaid (~1 MB) fica num chunk próprio, baixado no primeiro diagrama.
let mermaidPromise = null;
export function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((module) => {
      const mermaid = module.default || module;
      mermaid.initialize({ startOnLoad: false, theme: 'dark' });
      return mermaid;
    });
  }
  return mermaidPromise;
}

let mermaidIdCounter = 0;

export default function MermaidBlock({ source }) {
  const containerRef = useRef(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!containerRef.current) return undefined;
    let cancelled = false;
    const id = `mermaid-${mermaidIdCounter++}`;
    setError(null);
    loadMermaid().then((mermaid) => {
      if (cancelled) return;
      // mermaid@8: render(id, source) retorna o SVG como string
      const svg = mermaid.render(id, source);
      if (containerRef.current) {
        containerRef.current.innerHTML = svg;
      }
    }).catch(() => {
      if (!cancelled) setError('Erro ao renderizar diagrama Mermaid.');
    });
    return () => { cancelled = true; };
  }, [source]);

  if (error) {
    return <pre style={{ color: 'red' }}>{error}</pre>;
  }

  return (
    <div
      ref={containerRef}
      style={{ maxWidth: '100%', overflowX: 'auto', margin: '16px 0' }}
    />
  );
}
