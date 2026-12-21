import React from 'react';
import type { StopDepartureInfo } from '../types';
import { departureView, isCancelledDeparture } from '../lib/departures';
import { departureWait, lateMinutes } from '../lib/homeDepartures';
import { getRouteColor } from '../lib/routeColors';

interface DepartureRowProps {
  departure: StopDepartureInfo;
  now: number;
  stale: boolean;
  onSelect: (departure: StopDepartureInfo) => void;
}

/**
 * One departure on a phone: line, destination, minutes. A note appears only
 * when it changes what the reader should do or believe: late, cancelled, or
 * nothing but the timetable behind it.
 */
export const DepartureRow: React.FC<DepartureRowProps> = ({ departure, now, stale, onSelect }) => {
  const cancelled = isCancelledDeparture(departure);
  const late = stale || cancelled ? 0 : lateMinutes(departure);
  const muted = stale || cancelled;

  return (
    <button
      type="button"
      className={`mobile-row ${cancelled ? 'is-cancelled' : ''}`}
      disabled={!departureView(departure, now, stale).selectable}
      onClick={() => onSelect(departure)}
    >
      <span className="mobile-line" style={{ backgroundColor: getRouteColor(departure.line) }}>
        {departure.line}
      </span>
      <span className="mobile-row__main">{departure.headsign || 'Unknown destination'}</span>
      {cancelled && <span className="mobile-row__late">Cancelled</span>}
      {late > 0 && <span className="mobile-row__late">{late} min late</span>}
      {!cancelled && !departure.realtime && <span className="mobile-row__note">Scheduled</span>}
      <span className={`mobile-row__time ${muted ? 'is-stale' : ''}`}>{departureWait(departure, now, stale)}</span>
    </button>
  );
};
