/**
 * Search filters for Supabase's `.or()`, which takes one string where commas,
 * brackets and quotes have meaning. Text someone typed has to be quoted, or
 * "Smith, John" is read as two conditions and the whole search is refused.
 */

/** Matches rows where any of the columns contains the text, ignoring case. */
export function containsAny(columns: string[], text: string): string {
  const quoted = `"%${text.replace(/[\\"]/g, '\\$&')}%"`;
  return columns.map((column) => `${column}.ilike.${quoted}`).join(',');
}

/**
 * A pattern for the `match` operator that finds a phone number however it was
 * typed: "615-555", "(615) 555" and "615555" are the same search. Null when the
 * text is not part of a phone number.
 */
export function phonePattern(text: string): string | null {
  if (!/^[\d\s()+.-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return digits.length >= 3 ? digits.split('').join('[^0-9]*') : null;
}
