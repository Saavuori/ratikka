import React from 'react';
import { AlertTriangle, ChevronRight, Clock, Search } from 'lucide-react';
import type { Alert, StopDepartureInfo, StopInfo } from '../types';
import { departureView, isDepartureSourceStale } from '../lib/departures';
import { homeDepartures, lateMinutes } from '../lib/homeDepartures';
import { getRouteColor } from '../lib/routeColors';
import { relevantStopAlerts } from '../lib/stopAlerts';
import { useHomeStop } from '../hooks/useHomeStop';
import { MobileBar } from './MobileBar';

interface MobileHomeProps {
  /** The map's locate control is on, so the reader has allowed their location. */
  locating: boolean;
  alerts: Alert[];
  onSearch: () => void;
  onOpenStop: (stop: StopInfo, distance?: number) => void;
  onOpenDeparture: (departure: StopDepartureInfo) => void;
  onBrowseStops: () => void;
}

/**
 * What a phone shows when nothing is picked: where to, and what leaves next
 * from the reader's own stop. Everything else is a tap away.
 */
export const MobileHome: React.FC<MobileHomeProps> = ({
  locating,
  alerts,
  onSearch,
  onOpenStop,
  onOpenDeparture,
  onBrowseStops,
}) => {
  const { stop, distance, details, failed, now } = useHomeStop(locating);
  const stale = isDepartureSourceStale(details?.fetchedAt, now, failed);
  const departures = homeDepartures(details?.departures ?? [], now);
  const hasAlert = stop !== null && relevantStopAlerts(alerts, stop.gtfsId, details?.routes).length > 0;

  return (
    <MobileBar label="Search and departures">
      <button type="button" className="mobile-search" onClick={onSearch}>
        <Search size={20} aria-hidden="true" />
        Where to?
      </button>

      {!stop && (
        <button type="button" className="mobile-row mobile-row--link" onClick={onBrowseStops}>
          <Clock size={18} aria-hidden="true" />
          <span className="mobile-row__main">Departures from a stop</span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      )}

      {stop && (
        <>
          <div className="mobile-stop">
            <button type="button" className="mobile-stop__name" onClick={() => onOpenStop(stop, distance)}>
              <span className="mobile-stop__label">
                {stop.name}
                {distance !== undefined && `, ${Math.round(distance)} m`}
              </span>
              {hasAlert && <AlertTriangle size={16} className="mobile-stop__alert" role="img" aria-label="Service alert" />}
            </button>
            <button type="button" className="mobile-stop__other" onClick={onBrowseStops}>
              Other stops
            </button>
          </div>

          {departures.map((departure) => {
            const view = departureView(departure, now, stale);
            const late = stale ? 0 : lateMinutes(departure);
            return (
              <button
                type="button"
                key={`${departure.tripId}-${departure.scheduledDepartureTime}`}
                className="mobile-row"
                disabled={!view.selectable}
                onClick={() => onOpenDeparture(departure)}
              >
                <span className="mobile-line" style={{ backgroundColor: getRouteColor(departure.line) }}>
                  {departure.line}
                </span>
                <span className="mobile-row__main">{departure.headsign || 'Unknown destination'}</span>
                {late > 0 && <span className="mobile-row__late">{late} min late</span>}
                <span className={`mobile-row__time ${stale ? 'is-stale' : ''}`}>{view.countdown ?? view.time}</span>
              </button>
            );
          })}

          {departures.length === 0 && (
            <p className="mobile-note" role="status">
              {details ? 'No upcoming departures' : failed ? 'Could not load departures. Retrying.' : 'Loading departures…'}
            </p>
          )}
          {departures.length > 0 && stale && (
            <p className="mobile-note" role="status">Not updating. Showing the last known times.</p>
          )}
        </>
      )}
    </MobileBar>
  );
};
