// ─── Text Utilities ───────────────────────────────────────────────────────────
// Ported from the legacy text.js (pylone app).

export interface RGB { r: number; g: number; b: number }

/** Returns true if the string contains Arabic, Chinese, Japanese or similar scripts. */
export function hasNonLatinChars(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u4E00-\u9FFF\u3040-\u309F\u30A0-\u30FF]/.test(text);
}

/** Returns true if the string is primarily right-to-left (Arabic / Hebrew). */
export function isRTL(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F]/.test(text);
}

/**
 * Returns the plural form of `text`.
 * - If count ≤ 1, returns `text` unchanged.
 * - If `customPlural` is provided and non-empty, uses that.
 * - For non-Latin scripts (Arabic, etc.) the singular form is reused.
 * - Otherwise appends "s".
 */
export function getPluralText(
  text: string,
  count: number,
  customPlural?: string,
): string {
  if (count <= 1) return text;
  if (customPlural && customPlural.trim() !== '') return customPlural;
  if (hasNonLatinChars(text)) return text;
  return text + 's';
}

/**
 * Formats a counter string using a template.
 * Template tokens: `{count}`, `{text}`, `{icon}`
 */
export function formatCounter(
  count: number,
  text: string,
  format: string,
  customPlural?: string,
): string {
  const plural = getPluralText(text, count, customPlural);
  return format
    .replace('{count}', String(count))
    .replace('{text}', plural)
    .replace('{icon}', '📡');
}

/** Parses a CSS hex colour (#RRGGBB) into its RGB components. */
export function hexToRgb(hex: string): RGB {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16),
      }
    : { r: 0, g: 0, b: 0 };
}
