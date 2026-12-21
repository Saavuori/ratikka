import type { StopDepartureInfo } from '../types';
import { departureEpoch, departureView, isCancelledDeparture } from './departures';
import { DEPARTED_GRACE_MS } from './stopArrivals';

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

/** Past this, "at 23:40" is easier to use than "at 74 min". */
const COUNTDOWN_LIMIT_MS = 60 * 60_000;

/**
 * What the stop sheet lists: everything not yet gone, in the feed's order.
 * Cancelled departures stay until their time has passed, because someone may
 * be on their way to one.
 */
export function boardDepartures(departures: StopDepartureInfo[], now: number): StopDepartureInfo[] {
  return departures.filter((departure) => {
    const epoch = departureEpoch(departure);
    return epoch === undefined || epoch >= now - DEPARTED_GRACE_MS;
  });
}

/** The one time a row shows: minutes left, or the clock when it is far off. */
export function departureWait(departure: StopDepartureInfo, now: number, stale = false): string {
  const epoch = departureEpoch(departure);
  if (epoch !== undefined && (isCancelledDeparture(departure) || epoch - now > COUNTDOWN_LIMIT_MS)) {
    return new Date(epoch).toLocaleTimeString('en-GB', {
      timeZone: 'Europe/Helsinki', hour: '2-digit', minute: '2-digit',
    });
  }
  const view = departureView(departure, now, stale);
  return view.countdown ?? view.time;
}
