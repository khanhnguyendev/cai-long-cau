import { describe, expect, it } from 'vitest';
import { formatActivityTime, formatDate, formatRange, fromLocalInput, initials, slugify, toLocalInput, yearOf } from '../format';

describe('hub format', () => {
  it('slugifies Vietnamese titles', () => {
    expect(slugify('Giải Cầu Lông Mùa Đông 2026')).toBe('giai-cau-long-mua-dong-2026');
    expect(slugify('  Đêm Ma Sói!!  ')).toBe('dem-ma-soi');
    expect(slugify('***')).toBe('');
  });

  it('round-trips datetime-local values as Vietnam time', () => {
    const iso = fromLocalInput('2026-12-07T19:30');
    expect(iso).toBe('2026-12-07T12:30:00.000Z');
    expect(toLocalInput(iso)).toBe('2026-12-07T19:30');
    expect(fromLocalInput('')).toBeNull();
    expect(fromLocalInput('nonsense')).toBeNull();
  });

  it('formats dates in Vietnam time, not server time', () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Vietnam.
    expect(formatDate('2025-12-31T23:30:00Z')).toBe('1/1/2026');
    expect(yearOf('2025-12-31T23:30:00Z')).toBe('2026');
    expect(formatRange('2026-12-07T12:00:00Z', '2026-12-07T15:30:00Z')).toMatch(/7\/12\/2026 · 19:00 – 22:30$/);
    expect(formatRange('2026-04-30T00:00:00Z', '2026-05-02T10:00:00Z')).toBe('30/4/2026 – 2/5/2026');
  });

  it('builds initials', () => {
    expect(initials('Nguyễn Văn Minh')).toBe('NM');
    expect(initials('Linh')).toBe('LI');
  });

  it('formats activity times in Vietnam time', () => {
    expect(formatActivityTime('2026-07-25T06:00:00Z', '2026-07-25T09:30:00Z')).toBe('T7 25/7 · 13:00 – 16:30');
    expect(formatActivityTime('2026-07-25T11:30:00Z', null)).toBe('T7 25/7 · 18:30');
    expect(formatActivityTime('2026-07-25T15:00:00Z', '2026-07-25T18:00:00Z')).toBe('T7 25/7 22:00 – CN 26/7 01:00');
  });
});
