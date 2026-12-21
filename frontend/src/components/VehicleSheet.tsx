import React, { useContext, useRef, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, ChevronUp, X } from 'lucide-react';
import type { Alert, TripDetailsResponse, VehiclePosition } from '../types';
import { useLastSeenStop } from '../hooks/useLastSeenStop';
import { useSheetSwipe } from '../hooks/useSheetSwipe';
import { tripProgress } from '../lib/nextStop';
import { occupancyFraction, occupancyLabel } from '../lib/occupancy';
import { getRouteColor } from '../lib/routeColors';
import { vehicleAlerts } from '../lib/stopAlerts';
import { delayText, stopWait } from '../lib/vehicleSheet';
import { AlertList } from './AlertList';
import { MobileBar } from './MobileBar';
import { MobileNoticeContext } from './mobileNotice';
import { SheetAlert } from './SheetAlert';
import { VehicleDiagnostics, VehicleTelemetry } from './VehicleTechnical';

export interface VehicleSheetProps {
  vehicle: VehiclePosition;
  /** False for a trip picked from a timetable whose vehicle is not in the feed. */
  live: boolean;
  vehicles: Record<string, VehiclePosition>;
  tripDetails: TripDetailsResponse | null;
  failed: boolean;
  alerts: Alert[];
  now: number;
  isFollowing: boolean;
  /** Absent while the map is locked to it because the reader is on board. */
  onToggleFollow?: () => void;
  /** Folded to the few lines that matter, or pulled up to the stops. */
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onSelectVehicle: (veh: string) => void;
  onClose: () => void;
}

/**
 * The vehicle panel on a phone. Folded: where it is going, how late it is, the
 * next stop and Follow. Pulled up: every stop still to come. How fast, which
 * doors and what the radio says are one tap beyond that.
 */
export const VehicleSheet: React.FC<VehicleSheetProps> = ({
  vehicle, live, vehicles, tripDetails, failed, alerts, now, isFollowing, onToggleFollow,
  isCollapsed, onToggleCollapse, onSelectVehicle, onClose,
}) => {
  const lastSeenStopId = useLastSeenStop(vehicle);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [technical, setTechnical] = useState(false);
  const [showPassed, setShowPassed] = useState(false);
  const notice = useContext(MobileNoticeContext);
  const body = useRef<HTMLDivElement>(null);
  const swipe = useSheetSwipe({
    onUp: isCollapsed ? onToggleCollapse : undefined,
    onDown: isCollapsed ? undefined : onToggleCollapse,
  });

  const clock = new Date(now);
  const stops = tripDetails?.stops ?? [];
  const { currentStopIndex, nextStopIndex, source } = tripProgress(vehicle, stops, { lastSeenStopId, now: clock });
  const standing = currentStopIndex !== -1;
  const from = standing ? currentStopIndex : nextStopIndex;
  const relevant = vehicleAlerts(alerts, vehicle);
  const color = getRouteColor(vehicle.desi);

  const load = occupancyFraction(vehicle.mode, vehicle.occu);
  const late = live && vehicle.dl >= 60;
  const status = live ? delayText(vehicle.dl) : 'Not on the map yet';

  const head = (
    <div className="m-sheet__head">
      <span className="mobile-line mobile-line--large" style={{ backgroundColor: color }}>{vehicle.desi}</span>
      <div className="m-sheet__title">
        <h2>{tripDetails?.headsign || `Line ${vehicle.desi}`}</h2>
        <p>
          <span className={late ? 'is-late' : undefined}>{status}</span>
          {load !== null && ` · ${occupancyLabel(load)}`}
          {isCollapsed && relevant.length > 0 && (
            <AlertTriangle size={16} className="mobile-stop__alert" role="img" aria-label="Service alert" />
          )}
        </p>
      </div>
      <button type="button" className="sheet-icon-button" aria-label="Close vehicle" onClick={onClose}>
        <X size={20} aria-hidden="true" />
      </button>
    </div>
  );

  if (isCollapsed) {
    const stop = from === -1 ? undefined : stops[from];
    const next = !live || !stop
      ? source === 'end-of-line' ? 'End of the line' : 'Stops and times'
      : `${standing ? 'At' : 'Next:'} ${stop.name}`;
    return (
      <MobileBar label={`Line ${vehicle.desi}`}>
        <div className="vehicle-bar m-sheet" {...swipe}>
          <div className="sheet-handle" onClick={onToggleCollapse} />
          {head}
          <button type="button" className="mobile-row" onClick={onToggleCollapse}>
            <span className="mobile-row__main">{next}</span>
            {live && stop && !standing && (
              <span className="mobile-row__time">{stopWait(stop.realtimeArrival, clock)}</span>
            )}
            <ChevronUp size={20} role="img" aria-label="Show all stops" />
          </button>
          {live && onToggleFollow && (
            <button
              type="button"
              className="sheet-action"
              aria-pressed={isFollowing}
              onClick={onToggleFollow}
            >
              {isFollowing ? 'Stop following' : 'Follow'}
            </button>
          )}
        </div>
      </MobileBar>
    );
  }

  const first = showPassed || from === -1 ? 0 : from;
  return (
    <section className="glass-panel detail-popup m-sheet vehicle-sheet" aria-label={`Line ${vehicle.desi}`}>
      <div className="m-sheet__grip" {...swipe}>
        <div className="sheet-handle" onClick={onToggleCollapse} />
        {head}
      </div>
      {notice.sheet}
      {relevant.length > 0 && (
        <SheetAlert
          alerts={relevant}
          open={alertsOpen}
          onToggle={() => {
            setAlertsOpen((open) => !open);
            body.current?.scrollTo(0, 0);
          }}
        />
      )}

      <div ref={body} className="m-sheet__body">
        {alertsOpen && relevant.length > 0 && <AlertList alerts={relevant} />}

        {technical && live ? (
          <div className="sheet-technical">
            <VehicleTelemetry
              tram={vehicle}
              tripDetails={tripDetails}
              vehicles={vehicles}
              onSelectVehicle={onSelectVehicle}
            />
            <VehicleDiagnostics tram={vehicle} />
          </div>
        ) : (
          <>
            {!tripDetails && (
              <p className="mobile-note" role="status">
                {failed ? 'Could not load the stops.' : 'Loading stops…'}
              </p>
            )}
            {tripDetails && source === 'end-of-line' && !showPassed && (
              <p className="mobile-note">End of the line</p>
            )}
            {tripDetails && (from > 0 || source === 'end-of-line') && (
              <button type="button" className="m-sheet__link" onClick={() => setShowPassed((shown) => !shown)}>
                {showPassed ? 'Hide earlier stops' : 'Show earlier stops'}
              </button>
            )}
            {(source !== 'end-of-line' || showPassed) && (
              <ol className="vehicle-stops" style={{ '--line-color': color } as React.CSSProperties}>
                {stops.slice(first).map((stop, offset) => {
                  const index = first + offset;
                  const passed = source === 'end-of-line' || index < from;
                  const here = standing && index === currentStopIndex;
                  return (
                    <li
                      key={index}
                      className={passed ? 'is-passed' : index === from ? 'is-next' : undefined}
                      aria-current={index === from ? 'step' : undefined}
                    >
                      <span className="vehicle-stops__name">{stop.name}</span>
                      <span className="vehicle-stops__time">
                        {passed ? '' : here ? 'here' : stopWait(stop.realtimeArrival, clock)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </>
        )}
      </div>

      {live && (
        <button
          type="button"
          className="m-sheet__foot"
          onClick={() => {
            setTechnical((shown) => !shown);
            body.current?.scrollTo(0, 0);
          }}
        >
          {technical && <ChevronLeft size={18} aria-hidden="true" />}
          <span>{technical ? 'Back to stops' : 'Speed, doors and diagnostics'}</span>
          {!technical && <ChevronRight size={18} aria-hidden="true" />}
        </button>
      )}
    </section>
  );
};
