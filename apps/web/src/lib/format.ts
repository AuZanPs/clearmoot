export { formatIdr, formatIdrShort } from '@clearmoot/shared';

const TZ = 'Asia/Jakarta';

/** "Saturday, 14 December 2026" */
export function formatDate(ms: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: TZ,
  }).format(ms);
}

/** "14 Dec 2026" */
export function formatDateShort(ms: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: TZ,
  }).format(ms);
}

/** "19:00 WIB" */
export function formatTime(ms: number): string {
  return `${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(ms)} WIB`;
}

/** "Sat 14 Dec · 19:00 WIB" */
export function formatWhen(ms: number): string {
  const d = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: TZ,
  }).format(ms);
  return `${d} · ${formatTime(ms)}`;
}

/** Epoch ms → value for <input type="datetime-local"> in Jakarta time. */
export function toLocalInput(ms: number | null | undefined): string {
  if (!ms) return '';
  const jakarta = new Date(ms + 7 * 3600_000);
  return jakarta.toISOString().slice(0, 16);
}

/** <input type="datetime-local"> value (Jakarta time) → epoch ms. */
export function fromLocalInput(value: string): number | null {
  if (!value) return null;
  const ms = Date.parse(`${value}:00+07:00`);
  return Number.isNaN(ms) ? null : ms;
}

/** A rupiah text field → integer. "150.000", "150,000" and "150000" all read as 150000. */
export function parseIdr(value: string): number {
  const digits = value.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
}

/** 150000 → "150.000" for an input that shows thousands separators. */
export function idrInput(value: number): string {
  return value ? value.toLocaleString('en-US') : '';
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function waLink(phone: string, text: string): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
