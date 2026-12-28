import { ApiError, authHeaders, buildUrl, readError } from '@/services/apiClient';

export interface SseMessage {
  event: string;
  data: unknown;
}

interface StreamOptions {
  path: string;
  body: unknown;
  token: string | null;
  signal?: AbortSignal;
  timeoutMs?: number;
  onMessage: (message: SseMessage) => void;
}

const MAX_BUFFER_CHARS = 256 * 1024;

function mapError(error: unknown, userSignal?: AbortSignal): unknown {
  if (userSignal?.aborted) return error; // the user pressed Stop
  if (error instanceof ApiError) return error;
  if (error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
    return new ApiError(0, 'timeout', 'The request timed out.', null);
  }
  return new ApiError(0, 'network_error', 'Could not reach the server.', null);
}

function parseBlock(block: string): SseMessage | null {
  let event = 'message';
  const dataLines: string[] = [];
  for (const line of block.split('\n')) {
    if (line.startsWith(':')) continue; // comment / keep-alive
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  }
  if (dataLines.length === 0) return null;
  try {
    return { event: event.slice(0, 32), data: JSON.parse(dataLines.join('\n')) as unknown };
  } catch {
    return null; // never let a malformed frame crash the stream
  }
}

/** POSTs JSON and reads a text/event-stream response frame by frame. */
export async function streamSse(options: StreamOptions): Promise<void> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 100_000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;

  let response: Response;
  try {
    response = await fetch(buildUrl(options.path), {
      method: 'POST',
      headers: {
        Accept: 'text/event-stream',
        'Content-Type': 'application/json',
        ...authHeaders(options.token),
      },
      body: JSON.stringify(options.body),
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal,
    });
  } catch (error) {
    throw mapError(error, options.signal);
  }

  if (!response.ok) throw await readError(response);
  const requestId = response.headers.get('x-request-id');
  if (!response.headers.get('content-type')?.includes('text/event-stream') || !response.body) {
    throw new ApiError(response.status, 'bad_response', 'Unexpected server reply.', requestId);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n?/g, '\n');
      if (buffer.length > MAX_BUFFER_CHARS) {
        throw new ApiError(0, 'bad_response', 'Unexpected server reply.', requestId);
      }
      let index = buffer.indexOf('\n\n');
      while (index !== -1) {
        const message = parseBlock(buffer.slice(0, index));
        buffer = buffer.slice(index + 2);
        if (message) options.onMessage(message);
        index = buffer.indexOf('\n\n');
      }
    }
  } catch (error) {
    throw mapError(error, options.signal);
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}