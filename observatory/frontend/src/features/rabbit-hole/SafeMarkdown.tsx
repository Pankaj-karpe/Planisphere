import { Fragment, type ReactNode } from 'react';
import { parseMarkdown, type Block, type Inline } from '@/features/rabbit-hole/markdown';

function inline(nodes: Inline[]): ReactNode {
  return nodes.map((n, i) => {
    switch (n.t) {
      case 'text': return <Fragment key={i}>{n.v}</Fragment>;
      case 'strong': return <strong key={i} className="font-semibold">{inline(n.c)}</strong>;
      case 'em': return <em key={i}>{inline(n.c)}</em>;
      case 'code': return <code key={i} className="rounded bg-surface-2 px-1 py-0.5 text-[0.9em]">{n.v}</code>;
      case 'link':
        return (
          <a key={i} href={n.href} target="_blank" rel="noopener noreferrer nofollow" className="text-accent underline underline-offset-2">
            {inline(n.c)}
          </a>
        );
    }
  });
}

function block(b: Block, i: number): ReactNode {
  switch (b.t) {
    case 'h': {
      const cls = 'mt-6 font-semibold first:mt-0 ' + (b.level === 2 ? 'text-lg' : 'text-base');
      return b.level === 2 ? <h2 key={i} className={cls}>{inline(b.c)}</h2>
        : b.level === 3 ? <h3 key={i} className={cls}>{inline(b.c)}</h3>
          : <h4 key={i} className={cls}>{inline(b.c)}</h4>;
    }
    case 'p': return <p key={i} className="leading-relaxed">{inline(b.c)}</p>;
    case 'ul': return <ul key={i} className="list-disc space-y-1 pl-5">{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ul>;
    case 'ol': return <ol key={i} className="list-decimal space-y-1 pl-5">{b.items.map((it, j) => <li key={j}>{inline(it)}</li>)}</ol>;
  }
}

/** Renders Markdown as React elements. Nothing here uses innerHTML. */
export function SafeMarkdown({ source }: { source: string }) {
  return <div className="space-y-3 text-sm text-ink">{parseMarkdown(source).map(block)}</div>;
}