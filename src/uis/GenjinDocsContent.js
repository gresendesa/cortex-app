// B-031: corpo do painel de docs Genjin (Markdown + GFM + Mermaid), carregado
// sob demanda por GenjinDocsButton para ficar fora do bundle inicial.
import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import MermaidBlock from './MermaidBlock';

export default function GenjinDocsContent({ content }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        code({ node, inline, className, children, ...props }) {
          if (!inline && className === 'language-mermaid') {
            return <MermaidBlock source={String(children).replace(/\n$/, '')} />;
          }
          return <code className={className} {...props}>{children}</code>;
        }
      }}
    >
      {content}
    </ReactMarkdown>
  );
}
