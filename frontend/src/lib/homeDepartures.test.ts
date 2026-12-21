import { describe, expect, it } from 'vitest';
import type { StopDepartureInfo } from '../types';
import { boardDepartures, departureWait, homeDepartures, lateMinutes } from './homeDepartures';

const NOW = 1_800_000_000_000;

const departure = (minutes: number, over: Partial<StopDepartureInfo> = {}) => ({
  line: '4',
  headsign: 'Katajanokka',
  realtime: true,
  tripId: `HSL:${minutes}`,
  scheduledDepartureTime: NOW + minutes * 60_000,
  realtimeDepartureTime: NOW + minutes * 60_000,
  departureDelay: 0,
  ...over,
} as StopDepartureInfo);

describe('homeDepartures', () => {
  it('keeps the two soonest, in order', () => {
    const picked = homeDepartures([departure(9), departure(3), departure(5)], NOW);
    expect(picked.map((d) => d.tripId)).toEqual(['HSL:3', 'HSL:5']);
  });

  it('skips departures that have left, are cancelled or have no time', () => {
    const picked = homeDepartures([
      departure(-1),
      departure(2, { realtimeState: 'CANCELED' }),
      departure(3, { scheduledDepartureTime: undefined, realtimeDepartureTime: undefined }),
      departure(4),
    ], NOW);
    expect(picked.map((d) => d.tripId)).toEqual(['HSL:4']);
  });
});

describe('lateMinutes', () => {
  it('reports only a real delay of a minute or more', () => {
    expect(lateMinutes(departure(1, { departureDelay: 190 }))).toBe(3);
    expect(lateMinutes(departure(1, { departureDelay: 59 }))).toBe(0);
    expect(lateMinutes(departure(1, { departureDelay: -120 }))).toBe(0);
    expect(lateMinutes(departure(1, { departureDelay: 190, realtime: false }))).toBe(0);
  });
});

describe('the stop board', () => {
  it('keeps cancelled and just-due departures, but not ones that have gone', () => {
    const board = boardDepartures([
      departure(-2), departure(-0.5), departure(2, { realtimeState: 'CANCELED' }),
    ], NOW);
    expect(board.map((d) => d.tripId)).toEqual(['HSL:-0.5', 'HSL:2']);
  });

  it('counts minutes up to an hour, then gives the clock', () => {
    expect(departureWait(departure(12), NOW)).toBe('12 min');
    expect(departureWait(departure(74), NOW)).toMatch(/^\d\d:\d\d$/);
  });
});
