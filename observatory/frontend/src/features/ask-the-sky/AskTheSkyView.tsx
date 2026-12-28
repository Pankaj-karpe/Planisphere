import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/design-system/primitives/Button';
import { Spinner } from '@/design-system/primitives/Spinner';
import { ToolTraceChip } from '@/features/ask-the-sky/ToolTraceChip';
import { ToolTraceDrawer } from '@/features/ask-the-sky/ToolTraceDrawer';
import { UsagePill } from '@/features/ask-the-sky/UsagePill';
import { useUsage } from '@/features/ask-the-sky/useUsage';
import type { ChatMessage } from '@/features/ask-the-sky/types';
import { useCountdown } from '@/hooks/useCountdown';
import { useLocationStore } from '@/state/locationStore';
import { MAX_INPUT, useChatStore } from '@/state/chatStore';
import { cn } from '@/utils/cn';
import { validateLatLon } from '@/utils/geo';

const STARTERS = [
  'What planets can I see tonight?',
  'Is the Orion Nebula worth looking at tonight?',
  'When does the Moon rise tonight?',
] as const;

function Bubble({ message }: { message: ChatMessage }) {
  if (message.role === 'user') {
    return (
      <div className="ml-auto max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-accent/40 bg-accent/25 px-3.5 py-2.5 text-sm text-[#F3F5F8]">
        {message.content}
      </div>
    );
  }
  return (
    <div className="mr-auto w-full max-w-[94%] space-y-2">
      {message.trace.length > 0 && (
        <div className="space-y-1" aria-label="Tools used">
          {message.trace.map((t) => <ToolTraceChip key={t.id} item={t} />)}
        </div>
      )}
      {(message.content || message.pending) && (
        <div className="whitespace-pre-wrap break-words rounded-2xl rounded-bl-md border border-line/70 bg-[#0e121e]/85 px-3.5 py-2.5 text-sm leading-relaxed text-[#F3F5F8] backdrop-blur-md">
          {message.content || (
            <span className="inline-flex items-center gap-2 text-muted">
              <Spinner label="Thinking" className="h-3.5 w-3.5" /> Thinking…
            </span>
          )}
        </div>
      )}
      {message.truncated && (
        <p className="text-xs text-warning">The answer was cut off by the length limit.</p>
      )}
    </div>
  );
}

interface Props {
  variant: 'page' | 'dock';
  onClose?: () => void;
}

export function AskTheSkyView({ variant, onClose }: Props) {
  const messages = useChatStore((s) => s.messages);
  const status = useChatStore((s) => s.status);
  const error = useChatStore((s) => s.error);
  const blockedUntil = useChatStore((s) => s.blockedUntil);
  const send = useChatStore((s) => s.send);
  const stop = useChatStore((s) => s.stop);
  const clear = useChatStore((s) => s.clear);
  const dismissError = useChatStore((s) => s.dismissError);
  const place = useLocationStore((s) => s.place);
  const usage = useUsage();
  const wait = useCountdown(blockedUntil);
  const [draft, setDraft] = useState('');
  const [traceOpen, setTraceOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const streaming = status === 'streaming';
  const canSend = !streaming && wait === 0 && draft.trim().length > 0;

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const submit = (text: string): void => {
    const location = place ? validateLatLon(place.lat, place.lon) : null;
    if (send(text, location)) {
      setDraft('');
      stick.current = true;
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) submit(draft);
    }
  };

  return (
    <div
      className={cn(
        'pointer-events-auto relative flex min-h-0 flex-col rounded-2xl border border-line/70 bg-[#0b0e17]/80 text-[#F3F5F8] shadow-glow backdrop-blur-xl',
        variant === 'dock' ? 'h-full' : 'max-h-full',
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">Ask the Sky</h2>
          <UsagePill usage={usage.data} />
        </div>
        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" aria-expanded={traceOpen} onClick={() => setTraceOpen(true)}>
            How I know
          </Button>
          <Button size="sm" variant="ghost" disabled={messages.length === 0} onClick={clear}>
            New chat
          </Button>
          {onClose && (
            <Button size="sm" variant="ghost" aria-label="Close assistant" onClick={onClose}>✕</Button>
          )}
        </div>
      </header>

      <div
        ref={listRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3"
      >
        {messages.length === 0 ? (
          <div className="space-y-2">
            <p className="text-sm text-muted">Ask about tonight&rsquo;s sky. I compute it, then explain it.</p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submit(q)}
                  disabled={streaming || wait > 0}
                  className="rounded-full border border-line/70 bg-[#0e121e]/80 px-3 py-1.5 text-left text-xs hover:border-accent/60 disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => <Bubble key={m.id} message={m} />)
        )}
      </div>

      <div className="space-y-2 border-t border-line/60 px-3 py-2.5">
        {!place && (
          <p className="text-xs text-warning">
            Set your location on the{' '}
            <Link to="/tonight" className="underline underline-offset-2">Tonight page</Link> so I can compute your sky.
          </p>
        )}
        {error && (
          <div role="alert" className="flex items-start justify-between gap-2 rounded-lg border border-warning/50 bg-warning/10 px-2.5 py-2 text-xs text-[#F3F5F8]">
            <span>
              {error.message}
              {wait > 0 && <span className="ml-1 tabular-nums">Try again in {wait}s.</span>}
              {error.kind === 'auth' && (
                <Link to="/login?next=/ask" className="ml-1 underline underline-offset-2">Sign in</Link>
              )}
            </span>
            <button type="button" aria-label="Dismiss" className="text-muted hover:text-ink" onClick={dismissError}>✕</button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, MAX_INPUT))}
            onKeyDown={onKeyDown}
            rows={2}
            maxLength={MAX_INPUT}
            placeholder="What should I look at tonight?"
            aria-label="Message"
            className="min-h-[2.75rem] flex-1 resize-none rounded-lg border border-line bg-[#0e121e] px-3 py-2 text-sm text-[#F3F5F8] placeholder:text-muted"
          />
          {streaming ? (
            <Button variant="secondary" onClick={stop}>Stop</Button>
          ) : (
            <Button disabled={!canSend} onClick={() => submit(draft)}>Send</Button>
          )}
        </div>
        <p className="text-[11px] leading-snug text-muted">
          Times are in <span className="font-medium">UTC</span>. Answers are grounded in computed tool results,
          not formal proof, and the AI can still make mistakes.
          {draft.length > 1500 && <span className="ml-1 tabular-nums">{draft.length}/{MAX_INPUT}</span>}
        </p>
      </div>

      <ToolTraceDrawer open={traceOpen} onClose={() => setTraceOpen(false)} messages={messages} />
    </div>
  );
}