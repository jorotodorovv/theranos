const MAX_SEARCH_TOKENS = 8;

/** Extracts normalized lowercase alphanumeric search tokens from a free-text query. */
export function toSearchTokens(search: string): string[] {
  const tokens = search.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  if (!tokens) return [];
  return tokens.slice(0, MAX_SEARCH_TOKENS);
}

/** Case-insensitive pattern matching any search token as a substring, or null when there is nothing to highlight. */
export function buildHighlightPattern(search: string): RegExp | null {
  const tokens = toSearchTokens(search);
  if (tokens.length === 0) return null;
  const escaped = [...new Set(tokens)]
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(${escaped.join('|')})`, 'giu');
}
