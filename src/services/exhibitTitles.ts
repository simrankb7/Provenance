/** Display-safe exhibit title formatting and shortening. */

/** Shared title limit for new user and AI-created museum exhibits. */
export const MAX_EXHIBIT_TITLE_LENGTH = 36;

export function limitExhibitTitleInput(title: string): string {
  return Array.from(title).slice(0, MAX_EXHIBIT_TITLE_LENGTH).join('');
}

export function normalizeExhibitTitle(title: string): string {
  return limitExhibitTitleInput(title.trim());
}

/** Display legacy names without changing historical Firestore records. */
export function fitExhibitPlaqueTitle(
  ctx: CanvasRenderingContext2D,
  title: string,
  maxWidth: number,
): string {
  let label = title.trim() || 'Untitled discovery';
  if (ctx.measureText(label).width <= maxWidth) return label;
  const chars = Array.from(label);
  while (chars.length > 1 && ctx.measureText(chars.join('') + '…').width > maxWidth) {
    chars.pop();
  }
  label = chars.join('').trimEnd() + '…';
  return label;
}
