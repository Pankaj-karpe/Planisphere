export type Inline =
  | { t: 'text'; v: string }
  | { t: 'strong'; c: Inline[] }
  | { t: 'em'; c: Inline[] }
  | { t: 'code'; v: string }
  | { t: 'link'; href: string; c: Inline[] };
export type Block =
  | { t: 'h'; level: 2 | 3 | 4; c: Inline[] }
  | { t: 'p'; c: Inline[] }
  | { t: 'ul'; items: Inline[][] }
  | { t: 'ol'; items: Inline[][] };

const TOKEN = /(\*\*([^*]+)\*\*)|(\*([^*\s][^*]*)\*)|(`([^`]+)`)|(\[([^\]]+)\]\((https:\/\/[^\s)]+)\))/;
const MAX_CHARS = 30_000;

export function parseInline(text: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let rest = text;
  while (rest.length > 0) {
    const m = TOKEN.exec(rest);
    if (!m || depth > 3) {
      out.push({ t: 'text', v: rest });
      break;
    }
    if (m.index > 0) out.push({ t: 'text', v: rest.slice(0, m.index) });
    if (m[2] !== undefined) out.push({ t: 'strong', c: parseInline(m[2], depth + 1) });
    else if (m[4] !== undefined) out.push({ t: 'em', c: parseInline(m[4], depth + 1) });
    else if (m[6] !== undefined) out.push({ t: 'code', v: m[6] });
    else if (m[8] !== undefined && m[9] !== undefined) out.push({ t: 'link', href: m[9], c: parseInline(m[8], depth + 1) });
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

/** A small Markdown subset. Raw HTML is never interpreted: `<b>` stays literal text. */
export function parseMarkdown(src: string): Block[] {
  const lines = src.slice(0, MAX_CHARS).replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushPara = (): void => {
    if (para.length > 0) blocks.push({ t: 'p', c: parseInline(para.join(' ')) });
    para = [];
  };
  const flushList = (): void => {
    if (list) {
      const items = list.items.map((i) => parseInline(i));
      blocks.push(list.ordered ? { t: 'ol', items } : { t: 'ul', items });
    }
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (line.trim() === '') {
      flushPara();
      flushList();
    } else if (heading?.[1] !== undefined && heading[2] !== undefined) {
      flushPara();
      flushList();
      blocks.push({ t: 'h', level: heading[1].length <= 2 ? 2 : heading[1].length === 3 ? 3 : 4, c: parseInline(heading[2]) });
    } else if (bullet?.[1] !== undefined || numbered?.[1] !== undefined) {
      flushPara();
      const ordered = numbered !== null && bullet === null;
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((bullet?.[1] ?? numbered?.[1]) as string);
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return blocks;
}