export type MarkdownBlock =
  | { type: "text"; text: string }
  | { type: "heading"; level: 1 | 2 | 3; text: string; id: string };

const HEADING = /^\s{0,3}(#{1,3})\s+(.+?)\s*#*\s*$/;

export function messageAnchor(messageId: string) {
  return `message-${messageId}`;
}

export function headingAnchor(messageId: string, index: number) {
  return `heading-${messageId}-${index}`;
}

export function splitMarkdown(messageId: string, markdown: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const buffer: string[] = [];
  let fenced = false;
  let headingIndex = 0;

  const flush = () => {
    const text = buffer.join("\n").trim();
    buffer.length = 0;
    if (text) blocks.push({ type: "text", text });
  };

  for (const line of markdown.split("\n")) {
    if (/^\s{0,3}```/.test(line)) {
      fenced = !fenced;
      buffer.push(line);
      continue;
    }

    const match = fenced ? null : HEADING.exec(line);
    const level = match?.[1]?.length;
    const text = match?.[2]?.trim();
    if (level !== 1 && level !== 2 && level !== 3 || !text) {
      buffer.push(line);
      continue;
    }

    flush();
    blocks.push({
      type: "heading",
      level,
      text,
      id: headingAnchor(messageId, headingIndex),
    });
    headingIndex += 1;
  }

  flush();
  return blocks;
}
