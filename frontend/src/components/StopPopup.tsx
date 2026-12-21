/* eslint-disable react-hooks/set-state-in-effect */
import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { StopDetailsResponse, Alert, VehiclePosition } from '../types';
import { fetchStopDetails } from '../lib/api';
import { getRouteColor } from '../lib/routeColors';
import { relevantStopAlerts } from '../lib/stopAlerts';
import { X, Clock, AlertTriangle, Loader2, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { useIsMobile } from '../hooks/useIsMobile';
import { usePanelSwipe } from '../hooks/usePanelSwipe';
import { useSavedStops } from '../hooks/useSavedStops';
import { departureView, isCancelledDeparture, isDepartureSourceStale, MAX_SAVED_STOPS, pollDepartures } from '../lib/departures';
import { arrivalVehicleModes, focusedArrival, nextArrivals, walkVerdict } from '../lib/stopArrivals';
import type { ArrivalFocus } from '../lib/stopArrivals';
import { ArrivalHeadline } from './ArrivalHeadline';
import './departures.css';
import type { ModeFlags } from '../lib/modes';

interface StopPopupProps {
  stopId: string;
  stopName: string;
  stopCode: string;
  onClose: () => void;
  onSelectTripId: (tripId: string, lineDesi: string) => void;
  onStopDeparturesLoaded?: (tripIds: string[]) => void;
  onStopRoutesLoaded?: (routes: string[]) => void;
  onStopCoordsLoaded?: (lat: number, lng: number) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  alerts: Alert[];
  /** Live positions, used to name the vehicle behind the next departure. */
  vehicles: VehiclePosition[];
  /** Which live feeds this stop's departures need streaming to be trackable. */
  onArrivalModesLoaded?: (modes: ModeFlags) => void;
  /** The arrival the map should follow, or null when tracking is off. */
  onArrivalFocusChange?: (focus: ArrivalFocus | null) => void;
  /** Walking distance to this stop in metres, when it is known. */
  walkDistance?: number;
  /** True while the map is already following this stop's next arrival. */
  autoTrack?: boolean;
}

export const StopPopup: React.FC<StopPopupProps> = ({
  stopId,
  stopName,
  stopCode,
  onClose,
  onSelectTripId,
  onStopDeparturesLoaded,
  onStopRoutesLoaded,
  onStopCoordsLoaded,
  isCollapsed,
  onToggleCollapse,
  alerts = [],
  vehicles,
  onArrivalModesLoaded,
  onArrivalFocusChange,
  walkDistance,
  autoTrack = false,
}) => {
  const [response, setResponse] = useState<{ stopId: string; data: StopDetailsResponse } | null>(null);
  const details = response?.stopId === stopId ? response.data : null;
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const { savedStops, toggleStop } = useSavedStops();
  const savedStop = savedStops.find((stop) => stop.gtfsId === stopId);
  const stale = isDepartureSourceStale(details?.fetchedAt, now, Boolean(error));
  // The timetable is what the panel is for, so alerts stay folded away until
  // asked for — a stop served by many routes can otherwise collect enough of
  // them to fill the panel on its own.
  const [alertsExpanded, setAlertsExpanded] = useState<boolean>(false);
  const isMobile = useIsMobile();
  // While an arrival is being followed, a phone shows only the countdown card:
  // the map is where the vehicle is, so the sheet shrinks to a strip rather
  // than covering it. "All departures" opens the full timetable again. Set
  // per stop, so the next stop opened starts from how it was opened.
  const [peekStop, setPeekStop] = useState<string | null>(autoTrack ? stopId : null);
  const [shownStop, setShownStop] = useState(stopId);
  if (shownStop !== stopId) {
    setShownStop(stopId);
    setPeekStop(autoTrack ? stopId : null);
  }
  const peek = isMobile && peekStop === stopId;
  const swipe = usePanelSwipe('right', isCollapsed, onToggleCollapse);

  // The next arrivals, recomputed as positions stream in. `now` also ticks
  // every second, so a countdown never goes stale between feed updates.
  const arrivals = useMemo(
    () => nextArrivals(details?.departures ?? [], vehicles, now, { stopId }),
    [details, vehicles, now, stopId],
  );
  const [trackedTripId, setTrackedTripId] = useState<string | null>(null);
  const arrival = focusedArrival(arrivals, trackedTripId ?? undefined);
  const tracking = trackedTripId !== null;
  const verdict = walkVerdict(walkDistance, arrival?.etaMs);

  // A tracked departure eventually leaves. Rather than stranding the map on a
  // vehicle that has gone, follow whatever is next through the same pin.
  useEffect(() => {
    if (tracking && arrival && arrival.departure.tripId !== trackedTripId) {
      setTrackedTripId(arrival.departure.tripId);
    }
  }, [tracking, arrival, trackedTripId]);

  // Opened from "Catch the next one": start following as soon as there is
  // something locatable to follow, without a second tap. It fires once — a
  // reader who then presses "Stop tracking" means it.
  const autoTracked = useRef(false);
  useEffect(() => {
    autoTracked.current = false;
  }, [stopId]);
  useEffect(() => {
    if (autoTrack && !autoTracked.current && arrival?.vehicle) {
      autoTracked.current = true;
      setTrackedTripId(arrival.departure.tripId);
    }
  }, [autoTrack, arrival]);

  const toggleTracking = () => {
    if (tracking) {
      setTrackedTripId(null);
      return;
    }
    setTrackedTripId(arrival?.departure.tripId ?? null);
    setPeekStop(stopId);
  };

  const publishFocus = useEffectEvent((focus: ArrivalFocus | null) => onArrivalFocusChange?.(focus));
  const focusVehicleId = arrival?.vehicle?.veh;
  const focusTripId = arrival?.departure.tripId;
  const focusLine = arrival?.departure.line;
  useEffect(() => {
    publishFocus(tracking && focusVehicleId && focusTripId
      ? { stopId, tripId: focusTripId, vehicleId: focusVehicleId, line: focusLine ?? '' }
      : null);
  }, [tracking, stopId, focusVehicleId, focusTripId, focusLine]);
  useEffect(() => () => publishFocus(null), []);

  // Sorted worst-first, so the head of the list sets the summary's colour.
  const relevantAlerts = relevantStopAlerts(alerts, stopId, details?.routes);
  const worstSeverity = relevantAlerts[0]?.severityLevel ?? 'INFO';

  const publishDetails = useEffectEvent((data: StopDetailsResponse) => {
    onStopDeparturesLoaded?.(data.departures.filter((d) => !isCancelledDeparture(d)).map((d) => d.tripId).filter(Boolean));
    onStopRoutesLoaded?.(data.routes || []);
    onArrivalModesLoaded?.(arrivalVehicleModes(data.departures));
    if (data.stop) onStopCoordsLoaded?.(data.stop.lat, data.stop.lon);
  });

  useEffect(() => {
    setResponse(null);
    setLoading(true);
    setError(null);
    setAlertsExpanded(false);
    setTrackedTripId(null);
    setNow(Date.now());
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const stopPolling = pollDepartures(
      (signal) => fetchStopDetails(stopId, 8, signal),
      (data) => {
        setResponse({ stopId, data });
        setLoading(false);
        setError(null);
        setNow(Date.now());
        publishDetails(data);
      },
      () => {
        setError('Could not update departures. Retrying automatically.');
        setLoading(false);
      },
    );

    return () => {
      stopPolling();
      clearInterval(clock);
    };
  }, [stopId]);

  // The internal stop id is only useful when reporting a problem, so a phone
  // shows the subtitle only when it carries something a traveller acts on.
  const platform = details?.stop.platformCode ? `Platform ${details.stop.platformCode}` : null;
  const subtitle = isMobile ? platform : [stopId, platform].filter(Boolean).join(' · ');

  // On a phone the note shares its line with the section label, so it says only
  // how old the data is; the desktop panel has room to explain the cadence too.
  const age = details?.fetchedAt
    ? `${Math.max(0, Math.floor((now - details.fetchedAt) / 1000))}s ago`
    : null;
  const freshness = isMobile
    ? [stale ? 'Stale' : 'Live', age].filter(Boolean).join(' · ')
    : `${stale ? 'Stale · last known departures' : 'Updates every 18 seconds'}${age ? ` · source ${age}` : ' · source time unavailable'}`;

  return (
    <div
      className={`glass-panel detail-popup stop-popup ${isCollapsed ? 'collapsed' : ''} ${peek ? 'is-peek' : ''}`}
      style={{ pointerEvents: 'auto' }}
      {...swipe}
      onClick={() => {
        if (isCollapsed) {
          onToggleCollapse();
        }
      }}
    >
      {/* Drag handle affordance (mobile bottom-sheet only) */}
      <div className="sheet-handle" onClick={() => !isCollapsed && onToggleCollapse()} />

      {/* Collapse/Expand Toggle Tab */}
      <button
        className="detail-toggle-tab"
        onClick={onToggleCollapse}
        aria-label={isCollapsed ? 'Show Timetable' : 'Hide Timetable'}
      >
        <span className="icon-desktop">
          {isCollapsed ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </span>
        <span className="icon-mobile">
          {isCollapsed ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>

      {/* Everything above the timetable stays put while the departures scroll —
          on a phone the sheet is short enough that a scrolling header would
          take the stop's own name off screen. */}
      <div className="sheet-head">
        {/* Header */}
        <div className="panel-header" style={{ padding: '0 0 16px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '0.85rem', fontWeight: 700, margin: 0 }}>{stopName}</h2>
              {stopCode && (
                <span style={{ fontSize: '0.65rem', backgroundColor: 'var(--bg-button)', border: '1px solid var(--border-glow)', padding: '2px 6px', borderRadius: '4px', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                  {stopCode}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="panel-subtitle" style={{ fontFamily: 'monospace', marginTop: '4px', fontSize: '0.65rem' }}>
                {subtitle}
              </p>
            )}
          </div>
          {!isCollapsed && (
            <button
              onClick={onToggleCollapse}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
                outline: 'none',
              }}
              aria-label="Collapse panel"
              className="panel-collapse-btn"
            >
              {isMobile ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
          )}
          <button onClick={onClose} className="close-btn" aria-label="Close stop departures">
            <X size={18} />
          </button>
        </div>
        {!peek && <button
          type="button"
          className="save-stop-button"
          aria-pressed={Boolean(savedStop)}
          disabled={!savedStop && (!details || savedStops.length >= MAX_SAVED_STOPS)}
          onClick={() => {
            const stop = savedStop ?? details?.stop;
            if (stop) toggleStop(stop);
          }}
        >
          {savedStop ? 'Remove saved stop' : savedStops.length >= MAX_SAVED_STOPS ? '10 saved stops maximum' : 'Save stop'}
        </button>}

        {/* Service alerts — a one-line summary that expands into a scrollable
            list, so the timetable below always keeps its share of the panel. */}
        {!peek && relevantAlerts.length > 0 && (
          <div className="stop-alerts">
            <button
              className={`stop-alerts-summary severity-${worstSeverity.toLowerCase()}`}
              onClick={() => setAlertsExpanded((v) => !v)}
              aria-expanded={alertsExpanded}
            >
              <AlertTriangle size={14} className="stop-alerts-icon" />
              <span className="stop-alerts-count">
                {relevantAlerts.length === 1
                  ? '1 service alert'
                  : `${relevantAlerts.length} service alerts`}
              </span>
              {!alertsExpanded && (
                <span className="stop-alerts-preview">{relevantAlerts[0].headerText}</span>
              )}
              {alertsExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {alertsExpanded && (
              <div className="stop-alerts-list">
                {relevantAlerts.map((alert, idx) => (
                  <div key={idx} className={`stop-alert severity-${alert.severityLevel.toLowerCase()}`}>
                    <h4 className="stop-alert-title">{alert.headerText}</h4>
                    {alert.descriptionText && (
                      <p className="stop-alert-desc">{alert.descriptionText}</p>
                    )}
                    {alert.url && (
                      <a
                        href={alert.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="stop-alert-link"
                      >
                        Official Info <ExternalLink size={8} />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="timeline-container" style={{ flex: 1, marginTop: '16px' }}>
        {/* Routes serving stop */}
        {!peek && details && details.routes && details.routes.length > 0 && (
          <div className="stop-lines">
            <div className="legend-title">Lines serving this stop</div>
            <div className="routes-chips">
              {details.routes.map((route) => (
                <span
                  key={route}
                  className="route-chip"
                  style={{ backgroundColor: getRouteColor(route), borderColor: getRouteColor(route), color: '#ffffff' }}
                >
                  {route}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Loading Spinner */}
        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '48px 0', gap: '12px', color: '#94a3b8' }}>
            <Loader2 className="animate-spin" style={{ color: '#34d399' }} size={24} />
            <span style={{ fontSize: '0.75rem' }}>Loading timetable...</span>
          </div>
        )}

        {/* Error Fallback */}
        {error && (
          <div className="departures-message" role="status">
            {error}
          </div>
        )}

        {/* Departures List */}
        {!loading && details && (
          <div>
            {!peek && <div className="legend-title" style={{ marginBottom: '8px' }}>Next arrival</div>}
            <ArrivalHeadline
              arrival={arrival}
              now={now}
              stale={stale}
              verdict={verdict}
              tracking={tracking}
              onToggleTracking={toggleTracking}
            />
            {peek ? (
              <button type="button" className="stop-peek-expand" onClick={() => setPeekStop(null)}>
                <ChevronUp size={14} aria-hidden="true" />
                All departures
                {relevantAlerts.length > 0 && (
                  <span className={`stop-peek-alerts severity-${worstSeverity.toLowerCase()}`}>
                    <AlertTriangle size={12} aria-hidden="true" />
                    {relevantAlerts.length === 1 ? '1 alert' : `${relevantAlerts.length} alerts`}
                  </span>
                )}
              </button>
            ) : (<>
            <div className="departures-heading">
              <div className="legend-title">Upcoming Departures</div>
              <p className={`departures-freshness ${stale ? 'is-stale' : ''}`} role="status">
                {freshness}
              </p>
            </div>

            {details.departures.length === 0 ? (
              <div style={{ fontSize: '0.75rem', color: '#64748b', padding: '24px 0', textAlign: 'center' }}>
                No departures scheduled at this stop
              </div>
            ) : (
              <div className="departure-list">
                {details.departures.map((dep, idx) => {
                  const view = departureView(dep, now, stale);
                  return (
                  <button
                    type="button"
                    key={idx}
                    disabled={!view.selectable}
                    onClick={() => {
                      if (view.selectable) onSelectTripId(dep.tripId, dep.line);
                    }}
                    className={`departure-item departure-button ${view.status === 'Cancelled' ? 'is-cancelled' : ''}`}
                  >
                    <div className="departure-left">
                      <div className="departure-badge" style={{ backgroundColor: getRouteColor(dep.line), color: '#ffffff' }}>
                        {dep.line}
                      </div>
                      <div className="departure-dest-container">
                        <h4 className="departure-dest">
                          {dep.headsign || 'Unknown Destination'}
                        </h4>
                      </div>
                    </div>
                    <div className="departure-right">
                      <div className="departure-time">
                        <Clock size={12} style={{ color: '#64748b' }} />
                        <span>{view.time}{view.countdown && ` · ${view.countdown}`}</span>
                      </div>
                      <span className={`departure-status ${stale ? 'is-stale' : ''}`}>
                        {view.status}{view.delayText && ` · ${view.delayText}`}
                      </span>
                    </div>
                  </button>
                  );
                })}
              </div>
            )}
            </>)}
          </div>
        )}
      </div>
    </div>
  );
};
