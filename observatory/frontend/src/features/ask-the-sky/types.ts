export interface UsageOut {
  day: string;
  used_tokens: number;
  limit_tokens: number;
  remaining_tokens: number;
}

export interface ChatLocation {
  lat: number;
  lon: number;
}

export interface ChatRequestBody {
  messages: { role: 'user' | 'assistant'; content: string }[];
  location?: ChatLocation;
}

export type AgentEvent =
  | { type: 'text'; delta: string }
  | { type: 'tool_start'; id: string; name: string; summary: string }
  | {
      type: 'tool_end';
      id: string;
      name: string;
      ok: boolean;
      cached: boolean;
      durationMs: number;
      source: string;
    }
  | { type: 'done'; truncated: boolean; inputTokens: number; outputTokens: number }
  | { type: 'error'; code: string; message: string };

export interface TraceItem {
  id: string;
  name: string;
  summary: string;
  status: 'running' | 'ok' | 'error';
  cached: boolean;
  durationMs: number | null;
  source: string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  trace: TraceItem[];
  truncated: boolean;
  pending: boolean;
}

export type ChatErrorKind =
  | 'auth' | 'busy' | 'rate' | 'quota' | 'unavailable' | 'timeout' | 'steps'
  | 'network' | 'invalid' | 'generic';

export interface ChatError {
  kind: ChatErrorKind;
  message: string;
}

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown, max = 1e9): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0;

/** Strips control characters (keeps newlines and tabs) from streamed text. */
export const cleanDelta = (value: string): string =>
  value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');

/** Single-line, length-capped text for labels. Rendered as plain text by React. */
export const cleanLine = (value: string, max: number): string =>
  value.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, max);

export function parseAgentEvent(event: string, data: unknown): AgentEvent | null {
  if (!isRec(data)) return null;
  switch (event) {
    case 'text':
      return typeof data.delta === 'string' ? { type: 'text', delta: cleanDelta(data.delta) } : null;
    case 'tool_start':
      if (typeof data.id !== 'string' || typeof data.name !== 'string') return null;
      return {
        type: 'tool_start',
        id: cleanLine(data.id, 64),
        name: cleanLine(data.name, 64),
        summary: typeof data.summary === 'string' ? cleanLine(data.summary, 200) : '',
      };
    case 'tool_end':
      if (typeof data.id !== 'string' || typeof data.name !== 'string') return null;
      return {
        type: 'tool_end',
        id: cleanLine(data.id, 64),
        name: cleanLine(data.name, 64),
        ok: data.ok === true,
        cached: data.cached === true,
        durationMs: num(data.duration_ms, 600_000),
        source: typeof data.source === 'string' ? cleanLine(data.source, 80) : '',
      };
    case 'done': {
      const usage = isRec(data.usage) ? data.usage : {};
      return {
        type: 'done',
        truncated: data.truncated === true,
        inputTokens: num(usage.input_tokens),
        outputTokens: num(usage.output_tokens),
      };
    }
    case 'error':
      return {
        type: 'error',
        code: typeof data.code === 'string' ? cleanLine(data.code, 40) : 'generic',
        message: typeof data.message === 'string' ? cleanLine(data.message, 200) : '',
      };
    default:
      return null;
  }
}

export function parseUsage(raw: unknown): UsageOut {
  if (!isRec(raw) || typeof raw.day !== 'string') throw new Error('Bad usage payload');
  const fields = [raw.used_tokens, raw.limit_tokens, raw.remaining_tokens];
  if (!fields.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)) {
    throw new Error('Bad usage payload');
  }
  return {
    day: raw.day.slice(0, 10),
    used_tokens: raw.used_tokens as number,
    limit_tokens: raw.limit_tokens as number,
    remaining_tokens: raw.remaining_tokens as number,
  };
}