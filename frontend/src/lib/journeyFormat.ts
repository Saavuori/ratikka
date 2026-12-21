import type { JourneyItinerary, JourneyLeg } from '../types';
import { helsinkiDateTime } from './journeyMonitor';

export function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function formatDistance(metres: number): string {
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;
}

export function formatClock(epochMs: number): string {
  return helsinkiDateTime(epochMs).time;
}

export function legColor(leg: JourneyLeg): string {
  if (!leg.transit) return '#94a3b8';
  const c = leg.route?.color;
  if (c) return c.startsWith('#') ? c : `#${c}`;
  switch (leg.mode.toUpperCase()) {
    case 'BUS':
      return '#007ac9';
    case 'TRAM':
      return '#00985f';
    case 'SUBWAY':
      return '#ff6319';
    case 'RAIL':
      return '#8c4799';
    case 'FERRY':
      return '#00b9e4';
    default:
      return '#00985f';
  }
}

/**
 * When to set off and when that gets you there: minutes for the next hour, the
 * clock beyond that. Once it is well past, the time it left, so that an old
 * route never reads as one that can still be caught.
 */
export function leaveText({ startTime, endTime }: Pick<JourneyItinerary, 'startTime' | 'endTime'>, now: number): string {
  const minutes = Math.floor((startTime - now) / 60_000);
  const arrive = `arrive ${formatClock(endTime)}`;
  if (minutes < -1) return `Left ${formatClock(startTime)}, ${arrive}`;
  if (minutes <= 0) return `Leave now, ${arrive}`;
  if (minutes <= 60) return `Leave in ${minutes} min, ${arrive}`;
  return `Leave ${formatClock(startTime)}, ${arrive}`;
}
