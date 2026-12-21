import { describe, expect, it } from 'vitest';
import { formatDuration, leaveText } from './journeyFormat';

const now = Date.parse('2026-12-21T22:40:00+02:00');
const trip = (leaveIn: number) => ({ startTime: now + leaveIn * 60_000, endTime: now + (leaveIn + 14) * 60_000 });

describe('leaveText', () => {
  it('counts the minutes for the next hour', () => {
    expect(leaveText(trip(1), now)).toBe('Leave in 1 min, arrive 22:55');
    expect(leaveText(trip(60), now)).toBe('Leave in 60 min, arrive 23:54');
  });

  it('says to leave now in the last minute, and for a minute after', () => {
    expect(leaveText(trip(0.5), now)).toBe('Leave now, arrive 22:54');
    expect(leaveText(trip(-1), now)).toBe('Leave now, arrive 22:53');
  });

  it('gives the clock further ahead', () => {
    expect(leaveText(trip(75), now)).toBe('Leave 23:55, arrive 00:09');
  });

  it('does not offer a route that has gone', () => {
    expect(leaveText(trip(-5), now)).toBe('Left 22:35, arrive 22:49');
  });
});

describe('formatDuration', () => {
  it('splits off whole hours', () => {
    expect([840, 3600, 4500].map(formatDuration)).toEqual(['14 min', '1 h', '1 h 15 min']);
  });
});
