import type { AgentStreamEvent } from '@repo/shared-types';

export function parseSseFrames(chunk: string): AgentStreamEvent[] {
  const events: AgentStreamEvent[] = [];
  const blocks = chunk.split('\n\n');
  for (const block of blocks) {
    const dataLine = block.split('\n').find((line) => line.startsWith('data:'));
    if (!dataLine) continue;
    try {
      events.push(JSON.parse(dataLine.slice(5).trim()) as AgentStreamEvent);
    } catch {
      // Ignore incomplete frame
    }
  }
  return events;
}

export async function* readSseEventStream(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<AgentStreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lastSep = buffer.lastIndexOf('\n\n');
    if (lastSep === -1) continue;
    const completePart = buffer.slice(0, lastSep + 2);
    buffer = buffer.slice(lastSep + 2);

    for (const event of parseSseFrames(completePart)) {
      yield event;
    }
  }
}
