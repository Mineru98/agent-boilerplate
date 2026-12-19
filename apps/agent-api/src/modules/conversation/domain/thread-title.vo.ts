export function makeThreadTitle(text: string): string {
  const cleaned = text.replace(/^\/\w+\s*/, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '새 채팅';
  return cleaned.length > 26 ? `${cleaned.slice(0, 26)}…` : cleaned;
}

export function makeMessagePreview(content: string): string {
  return content.replace(/[#*`>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
}
