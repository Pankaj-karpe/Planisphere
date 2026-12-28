import { create } from 'zustand';
import {
  parseAgentEvent,
  type AgentEvent,
  type ChatError,
  type ChatLocation,
  type ChatMessage,
  type ChatRequestBody,
} from '@/features/ask-the-sky/types';
import { ApiError } from '@/services/apiClient';
import { queryClient } from '@/services/queryClient';
import { streamSse } from '@/services/sse';
import { getValidToken, useAuthStore } from '@/state/authStore';

export const MAX_INPUT = 2000;
const MAX_MESSAGES = 20;
const MAX_TOTAL = 12_000;
const MAX_CONTENT = 20_000;
const MAX_TRACE = 12;

interface ChatState {
  messages: ChatMessage[];
  status: 'idle' | 'streaming';
  error: ChatError | null;
  blockedUntil: number | null; // ms timestamp from a 429 Retry-After
  lastUsage: { input: number; output: number } | null;
  /** Returns false (and changes nothing) if the message cannot be sent right now. */
  send: (text: string, location: ChatLocation | null) => boolean;
  stop: () => void;
  clear: () => void;
  reset: () => void;
  dismissError: () => void;
}

type SetFn = (fn: (s: ChatState) => Partial<ChatState>) => void;

let controller: AbortController | null = null;
let counter = 0;
const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `m${Date.now()}-${counter++}`;

function buildHistory(all: ChatMessage[]): ChatRequestBody['messages'] {
  const out: ChatRequestBody['messages'] = [];
  let total = 0;
  for (let i = all.length - 1; i >= 0; i -= 1) {
    const m = all[i];
    if (!m) continue;
    const content = m.content.trim().slice(0, MAX_INPUT);
    if (!content) continue;
    if (out.length >= MAX_MESSAGES || total + content.length > MAX_TOTAL) break;
    total += content.length;
    out.unshift({ role: m.role, content });
  }
  while (out.length > 0 && out[0]?.role !== 'user') out.shift();
  return out;
}

const AGENT_ERRORS: Record<string, ChatError> = {
  timeout: { kind: 'timeout', message: 'That took too long. Please try again.' },
  too_many_steps: { kind: 'steps', message: "I couldn't finish that. Try a simpler question." },
  upstream_error: { kind: 'unavailable', message: 'The assistant is unavailable right now.' },
};

function fromApiError(err: ApiError): { error: ChatError; blockedUntil: number | null } {
  const until = err.retryAfter !== null ? Date.now() + err.retryAfter * 1000 : null;
  if (err.status === 401) {
    return { error: { kind: 'auth', message: 'Your session expired. Please sign in again.' }, blockedUntil: null };
  }
  if (err.status === 429 && err.code === 'quota_exceeded') {
    return { error: { kind: 'quota', message: 'Daily assistant limit reached. Try again tomorrow.' }, blockedUntil: null };
  }
  if (err.status === 429) {
    const busy = err.retryAfter !== null && err.retryAfter <= 10;
    return {
      error: busy
        ? { kind: 'busy', message: 'A previous chat is still running.' }
        : { kind: 'rate', message: 'Too many requests. Please slow down.' },
      blockedUntil: until,
    };
  }
  if (err.status === 503) {
    return { error: { kind: 'unavailable', message: 'The assistant is unavailable right now. Try again shortly.' }, blockedUntil: null };
  }
  if (err.status === 422) {
    return { error: { kind: 'invalid', message: "That message couldn't be sent. Try a shorter one." }, blockedUntil: null };
  }
  if (err.code === 'timeout') {
    return { error: { kind: 'timeout', message: 'That took too long. Please try again.' }, blockedUntil: null };
  }
  if (err.status === 0) {
    return { error: { kind: 'network', message: 'Could not reach the server.' }, blockedUntil: null };
  }
  return { error: { kind: 'generic', message: 'Something went wrong.' }, blockedUntil: null };
}

function patch(set: SetFn, id: string, fn: (m: ChatMessage) => ChatMessage): void {
  set((s) => ({ messages: s.messages.map((m) => (m.id === id ? fn(m) : m)) }));
}

function applyEvent(set: SetFn, id: string, ev: AgentEvent): void {
  switch (ev.type) {
    case 'text':
      patch(set, id, (m) => ({ ...m, content: (m.content + ev.delta).slice(0, MAX_CONTENT) }));
      break;
    case 'tool_start':
      patch(set, id, (m) =>
        m.trace.length >= MAX_TRACE
          ? m
          : {
              ...m,
              trace: [
                ...m.trace,
                { id: ev.id, name: ev.name, summary: ev.summary, status: 'running', cached: false, durationMs: null, source: null },
              ],
            },
      );
      break;
    case 'tool_end':
      patch(set, id, (m) => {
        const status: 'ok' | 'error' = ev.ok ? 'ok' : 'error';
        if (m.trace.some((t) => t.id === ev.id)) {
          return {
            ...m,
            trace: m.trace.map((t) =>
              t.id === ev.id ? { ...t, status, cached: ev.cached, durationMs: ev.durationMs, source: ev.source } : t,
            ),
          };
        }
        if (m.trace.length >= MAX_TRACE) return m;
        return {
          ...m,
          trace: [...m.trace, { id: ev.id, name: ev.name, summary: ev.name, status, cached: ev.cached, durationMs: ev.durationMs, source: ev.source }],
        };
      });
      break;
    case 'done':
      patch(set, id, (m) => ({ ...m, truncated: ev.truncated }));
      set(() => ({ lastUsage: { input: ev.inputTokens, output: ev.outputTokens } }));
      break;
    case 'error':
      set(() => ({ error: AGENT_ERRORS[ev.code] ?? { kind: 'generic', message: 'Something went wrong.' } }));
      break;
  }
}

function finalize(messages: ChatMessage[], id: string): ChatMessage[] {
  return messages.flatMap((m): ChatMessage[] => {
    if (m.id !== id) return [m];
    const trace = m.trace.map((t) => (t.status === 'running' ? { ...t, status: 'error' as const } : t));
    if (!m.content && trace.length === 0) return [];
    return [{ ...m, pending: false, trace }];
  });
}

export const useChatStore = create<ChatState>()((set, get) => {
  async function run(history: ChatRequestBody['messages'], location: ChatLocation | null, token: string, assistantId: string) {
    controller = new AbortController();
    const signal = controller.signal;
    const body: ChatRequestBody = { messages: history, ...(location ? { location } : {}) };
    try {
      await streamSse({
        path: '/agent/chat',
        body,
        token,
        signal,
        onMessage: (m) => {
          const ev = parseAgentEvent(m.event, m.data);
          if (ev) applyEvent(set, assistantId, ev);
        },
      });
    } catch (err) {
      if (!signal.aborted) {
        if (err instanceof ApiError) {
          if (err.status === 401) useAuthStore.getState().logout();
          const mapped = fromApiError(err);
          set(() => ({ error: mapped.error, blockedUntil: mapped.blockedUntil }));
        } else {
          set(() => ({ error: { kind: 'generic', message: 'Something went wrong.' } }));
        }
      }
    } finally {
      controller = null;
      set((s) => ({ status: 'idle', messages: finalize(s.messages, assistantId) }));
      void queryClient.invalidateQueries({ queryKey: ['agent', 'usage'] });
    }
  }

  return {
    messages: [],
    status: 'idle',
    error: null,
    blockedUntil: null,
    lastUsage: null,

    send: (text, location) => {
      const state = get();
      const content = text.trim();
      if (state.status === 'streaming' || content.length === 0 || content.length > MAX_INPUT) return false;
      if (state.blockedUntil !== null && state.blockedUntil > Date.now()) return false;
      const token = getValidToken();
      if (!token) {
        set(() => ({ error: { kind: 'auth', message: 'Please sign in to use the assistant.' } }));
        return false;
      }
      const userMsg: ChatMessage = { id: uid(), role: 'user', content, trace: [], truncated: false, pending: false };
      const assistant: ChatMessage = { id: uid(), role: 'assistant', content: '', trace: [], truncated: false, pending: true };
      const history = buildHistory([...state.messages, userMsg]);
      set(() => ({
        messages: [...state.messages, userMsg, assistant],
        status: 'streaming',
        error: null,
        blockedUntil: null,
      }));
      void run(history, location, token, assistant.id);
      return true;
    },

    stop: () => controller?.abort(),
    clear: () => {
      controller?.abort();
      set(() => ({ messages: [], error: null, blockedUntil: null, lastUsage: null }));
    },
    reset: () => {
      controller?.abort();
      set(() => ({ messages: [], status: 'idle', error: null, blockedUntil: null, lastUsage: null }));
    },
    dismissError: () => set(() => ({ error: null })),
  };
});