const DELETE_PATTERNS = [
  /삭제/i,
  /지워/i,
  /지우/i,
  /제거/i,
  /\/delete_item/i,
  /\/delete_order/i,
  /\bdelete\b/i,
  /\bremove\b/i,
  /\bdrop\b/i,
];

export function isDeleteIntent(message: string): boolean {
  return DELETE_PATTERNS.some((pattern) => pattern.test(message));
}
