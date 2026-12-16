import { parsePostDate } from './dates';

/** "March 4, 2026". An unreadable date gives '' rather than "Invalid Date". */
export function formatDate(isoDate: string): string {
  const date = parsePostDate(isoDate);
  if (!date) return '';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
