const CALENDAR_DAY_REGEX = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00(?::00(?:\.0+)?)?Z)?$/;

/**
 * Parses an API delivery date. The API stores a picked day as UTC midnight
 * ("2026-12-20T00:00:00.000Z"), which `new Date()` shows as Dec 19 in US time
 * zones, so those values become local midnight of the same calendar day.
 * Values with a real time are parsed as usual.
 */
export function parseDeliveryDate(value: string): Date {
  const match = CALENDAR_DAY_REGEX.exec(value);
  if (!match) return new Date(value);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** "YYYY-MM-DD" for a date input; empty string when missing or invalid. */
export function toDateInputValue(value?: string | null): string {
  if (!value) return "";
  const date = parseDeliveryDate(value);
  if (isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
