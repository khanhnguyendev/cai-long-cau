/** Dates are shown in Vietnam time (UTC+7, no DST) on server and client alike. */
const TZ = 'Asia/Ho_Chi_Minh';
const VN_OFFSET = '+07:00';

const dateFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, day: 'numeric', month: 'numeric', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const weekdayFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, weekday: 'long' });
const yearFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric' });

export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso));
}

const partsFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, day: '2-digit', month: 'numeric', weekday: 'short' });
const WEEKDAY_VI: Record<string, string> = { Sun: 'CN', Mon: 'T2', Tue: 'T3', Wed: 'T4', Thu: 'T5', Fri: 'T6', Sat: 'T7' };

/** A tear-off calendar leaf in Vietnam time: { day: "07", month: "12", weekday: "T7", sunday: false }. */
export function leafOf(iso: string): { day: string; month: string; weekday: string; sunday: boolean } {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { day: p.day ?? '', month: p.month ?? '', weekday: WEEKDAY_VI[p.weekday ?? ''] ?? '', sunday: p.weekday === 'Sun' };
}

export function yearOf(iso: string): string {
  return yearFmt.format(new Date(iso));
}

/** "Thứ bảy, 7/12/2026 · 19:00 – 22:30" or "7/12/2026 – 9/12/2026". */
export function formatRange(startIso: string, endIso: string | null): string {
  const s = new Date(startIso);
  const head = `${weekdayFmt.format(s).replace(/^./, (c) => c.toUpperCase())}, ${dateFmt.format(s)}`;
  const startTime = timeFmt.format(s);
  const hasTime = startTime !== '00:00';
  if (!endIso) return hasTime ? `${head} · ${startTime}` : head;
  const e = new Date(endIso);
  if (dateFmt.format(e) === dateFmt.format(s)) return `${head} · ${startTime} – ${timeFmt.format(e)}`;
  return `${dateFmt.format(s)} – ${dateFmt.format(e)}`;
}

const dayMonthFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: TZ, day: 'numeric', month: 'numeric' });

/** An activity inside an event: "T7 25/7 · 13:00 – 16:30", "T7 25/7 · 18:30", or "T7 25/7 – CN 26/7". */
export function formatActivityTime(startIso: string, endIso: string | null): string {
  const s = new Date(startIso);
  const day = (d: Date) => `${leafOf(d.toISOString()).weekday} ${dayMonthFmt.format(d)}`;
  const time = (d: Date) => timeFmt.format(d);
  if (!endIso) return `${day(s)} · ${time(s)}`;
  const e = new Date(endIso);
  if (dayMonthFmt.format(e) === dayMonthFmt.format(s)) return `${day(s)} · ${time(s)} – ${time(e)}`;
  return `${day(s)} ${time(s)} – ${day(e)} ${time(e)}`;
}

/** ISO → value for <input type="datetime-local"> in Vietnam time. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000);
  return d.toISOString().slice(0, 16);
}

/** <input type="datetime-local"> value (Vietnam time) → ISO, or null if empty/invalid. */
export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(`${v.length === 16 ? `${v}:00` : v}${VN_OFFSET}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** "Giải Cầu Lông Mùa Đông" → "giai-cau-long-mua-dong". */
export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? '';
  return (parts.length > 1 ? (parts[0][0] ?? '') + (last[0] ?? '') : last.slice(0, 2)).toUpperCase();
}

/** Stable hue per name, for initials avatars. */
export function hueOf(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return h;
}

/** True once `iso` is in the past (server-side checks only; never in a cached render). */
export function isPast(iso: string | null): boolean {
  return iso !== null && Date.parse(iso) < Date.now();
}
