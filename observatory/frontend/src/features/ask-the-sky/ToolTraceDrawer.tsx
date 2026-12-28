import { useEffect, useRef } from 'react';
import { Button } from '@/design-system/primitives/Button';
import { ToolTraceChip } from '@/features/ask-the-sky/ToolTraceChip';
import type { ChatMessage } from '@/features/ask-the-sky/types';

interface Props {
  open: boolean;
  onClose: () => void;
  messages: ChatMessage[];
}

/** Lists every tool call of the conversation, grouped by the question that caused it. */
export function ToolTraceDrawer({ open, onClose, messages }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const groups = messages.flatMap((m, i) => {
    if (m.role !== 'assistant' || m.trace.length === 0) return [];
    const question = messages.slice(0, i).reverse().find((x) => x.role === 'user')?.content ?? '';
    return [{ id: m.id, question, trace: m.trace }];
  });

  return (
    <section
      aria-label="How the assistant knows what it says"
      className="absolute inset-0 z-20 flex flex-col rounded-2xl bg-[#0b0e17]/95 backdrop-blur-md"
    >
      <header className="flex items-center justify-between gap-2 border-b border-line/60 px-4 py-3">
        <h2 className="text-sm font-semibold text-[#F3F5F8]">How I know this</h2>
        <Button ref={closeRef} size="sm" variant="secondary" onClick={onClose}>Close</Button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
        <p className="text-xs text-muted">
          Sky facts come from tools that compute them (Skyfield and the catalog), not from the AI&rsquo;s
          memory. Summaries are grounded in those tool outputs, which is not a formal proof. All times
          are UTC.
        </p>
        {groups.length === 0 && <p className="text-sm text-muted">No tools have been used yet.</p>}
        {groups.map((g) => (
          <div key={g.id} className="space-y-1.5">
            <p className="line-clamp-2 break-words text-xs font-medium text-[#F3F5F8]">&ldquo;{g.question}&rdquo;</p>
            {g.trace.map((t) => <ToolTraceChip key={t.id} item={t} />)}
          </div>
        ))}
      </div>
    </section>
  );
}