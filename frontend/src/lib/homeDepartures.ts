import type { StopDepartureInfo } from '../types';
import { departureEpoch, isCancelledDeparture } from './departures';

/** How many departures the phone's home bar has room for. */
export const HOME_DEPARTURES = 2;

/** The next departures worth a glance: still to leave, and actually running. */
export function homeDepartures(departures: StopDepartureInfo[], now: number): StopDepartureInfo[] {
  return departures
    .filter((departure) => {
      const epoch = departureEpoch(departure);
      return !isCancelledDeparture(departure) && epoch !== undefined && epoch > now;
    })
    .sort((a, b) => departureEpoch(a)! - departureEpoch(b)!)
    .slice(0, HOME_DEPARTURES);
}

/** Whole minutes behind schedule, or 0 for anything not worth mentioning. */
export function lateMinutes(departure: StopDepartureInfo): number {
  const delay = departure.departureDelay;
  if (!departure.realtime || typeof delay !== 'number' || !Number.isFinite(delay) || delay < 60) return 0;
  return Math.round(delay / 60);
}
