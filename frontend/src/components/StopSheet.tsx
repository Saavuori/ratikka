import React, { useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Star, X } from 'lucide-react';
import type { Alert, StopDepartureInfo } from '../types';
import { MAX_SAVED_STOPS } from '../lib/departures';
import { boardDepartures } from '../lib/homeDepartures';
import { DepartureRow } from './DepartureRow';
import { StopAlertList } from './StopAlertList';

export interface StopSheetProps {
  name: string;
  /** How far away the stop is and which platform, already worded. */
  subtitle: string;
  /** Undefined until the first answer arrives. */
  departures: StopDepartureInfo[] | undefined;
  now: number;
  stale: boolean;
  failed: boolean;
  /** Sorted worst first. */
  alerts: Alert[];
  saved: boolean;
  /** The reader already has as many saved stops as the app keeps. */
  savedFull: boolean;
  onToggleSaved: () => void;
  onSelectDeparture: (departure: StopDepartureInfo) => void;
  /** The line the map is following from this stop, if any. */
  followingLine: string | undefined;
  onStopFollowing: () => void;
  /** Set while the sheet is folded to one arrival; replaces the list. */
  peek: React.ReactNode | null;
  onExpand: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onClose: () => void;
}

/** The stop panel on a phone: what leaves next, and anything wrong with it. */
export const StopSheet: React.FC<StopSheetProps> = ({
  name, subtitle, departures, now, stale, failed, alerts, saved, savedFull, onToggleSaved,
  onSelectDeparture, followingLine, onStopFollowing, peek, onExpand, isCollapsed, onToggleCollapse, onClose,
}) => {
  const [alertsOpen, setAlertsOpen] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const [showFull, setShowFull] = useState(false);
  const peeking = peek !== null;
  const rows = boardDepartures(departures ?? [], now);
  const severity = (alerts[0]?.severityLevel ?? 'INFO').toLowerCase();

  return (
    <section
      className={`glass-panel detail-popup stop-popup stop-sheet ${isCollapsed ? 'collapsed' : ''} ${peeking ? 'is-peek' : ''}`}
      aria-label={`Departures from ${name}`}
      inert={isCollapsed}
    >
      <div className="sheet-handle" onClick={onToggleCollapse} />

      <header className="stop-sheet__head">
        <div className="stop-sheet__title">
          <h2>{name}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {!peeking && (
          <button
            type="button"
            className="sheet-icon-button"
            aria-label={saved ? 'Remove saved stop' : 'Save stop'}
            aria-pressed={saved}
            disabled={!saved && !departures}
            onClick={() => {
              const full = !saved && savedFull;
              setShowFull(full);
              if (!full) onToggleSaved();
            }}
          >
            <Star size={20} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        )}
        <button type="button" className="sheet-icon-button" aria-label="Close stop departures" onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      {showFull && (
        <p className="mobile-note" role="status">
          You can save {MAX_SAVED_STOPS} stops. Remove one to save this one.
        </p>
      )}

      {!peeking && alerts.length > 0 && (
        <button
          type="button"
          className={`stop-sheet__alert severity-${severity}`}
          aria-expanded={alertsOpen}
          onClick={() => {
            setAlertsOpen((open) => !open);
            // The alerts open at the top of a list that may be scrolled down.
            body.current?.scrollTo(0, 0);
          }}
        >
          <AlertTriangle size={18} aria-hidden="true" />
          <span className="stop-sheet__alert-text">
            {alertsOpen ? (alerts.length === 1 ? '1 alert' : `${alerts.length} alerts`) : alerts[0].headerText}
          </span>
          {!alertsOpen && alerts.length > 1 && <span>+{alerts.length - 1}</span>}
          {alertsOpen ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}
        </button>
      )}

      <div ref={body} className="stop-sheet__body">
        {!peeking && alertsOpen && <StopAlertList alerts={alerts} />}

        {!departures && (
          <p className="mobile-note" role="status">
            {failed ? 'Could not load departures. Retrying.' : 'Loading departures…'}
          </p>
        )}
        {departures && stale && (
          <p className="mobile-note" role="status">Not updating. Showing the last known times.</p>
        )}

        {departures && peek}
        {peeking && (
          <button type="button" className="stop-peek-expand" onClick={onExpand}>
            <ChevronUp size={16} aria-hidden="true" />
            All departures
            {alerts.length > 0 && (
              <span className={`stop-peek-alerts severity-${severity}`}>
                <AlertTriangle size={14} aria-hidden="true" />
                {alerts.length === 1 ? '1 alert' : `${alerts.length} alerts`}
              </span>
            )}
          </button>
        )}

        {departures && !peeking && (
          <>
            {followingLine && (
              <div className="stop-sheet__following">
                <span>The map is following line {followingLine}</span>
                <button type="button" onClick={onStopFollowing}>Stop</button>
              </div>
            )}
            {rows.map((departure, index) => (
              <DepartureRow
                key={`${departure.tripId}-${departure.scheduledDepartureTime ?? index}`}
                departure={departure}
                now={now}
                stale={stale}
                onSelect={onSelectDeparture}
              />
            ))}
            {rows.length === 0 && <p className="mobile-note">No upcoming departures</p>}
          </>
        )}
      </div>
    </section>
  );
};
