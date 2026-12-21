import React, { useContext, useLayoutEffect, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Alert, JourneyItinerary, JourneyLeg, JourneyStreetMode, VehiclePosition } from '../types';
import { formatClock, formatDistance, formatDuration, leaveText, legColor } from '../lib/journeyFormat';
import { isBikeLeg, journeyLegStatus } from '../lib/journeyMonitor';
import type { TransferEstimate } from '../lib/journeyMonitor';
import { useSheetSwipe } from '../hooks/useSheetSwipe';
import { AlertList } from './AlertList';
import { LegModeIcon } from './LegModeIcon';
import { MobileBar } from './MobileBar';
import { MobileNoticeContext } from './mobileNotice';

export interface JourneySheetProps {
  /** The two fields with their suggestions, while a place is being picked. */
  picker: React.ReactNode | null;
  /** Leave the picker without changing anything; absent while there is no route to go back to. */
  onCancelPicking?: () => void;
  onEdit: () => void;
  /** Focus the destination, once the picker is on screen. */
  onPickerShown: () => void;
  from: string;
  to: string;
  itineraries: JourneyItinerary[];
  selected: JourneyItinerary | null;
  isSelected: (itinerary: JourneyItinerary) => boolean;
  onSelect: (index: number) => void;
  loading: boolean;
  error: string | null;
  onSearchAgain: () => void;
  streetModes: { mode: JourneyStreetMode; label: string }[];
  streetMode: JourneyStreetMode;
  onStreetMode: (mode: JourneyStreetMode) => void;
  /** About the selected route. */
  stale: boolean;
  cancelled: boolean;
  transfers: TransferEstimate[];
  alerts: Alert[];
  vehicleFor: (leg: JourneyLeg) => VehiclePosition | undefined;
  onSelectVehicle?: (vehicle: VehiclePosition) => void;
  now: number;
  /** Folded to the chosen route, or pulled up to all of them. */
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onClose: () => void;
}

/** The lines a route rides, in order, or how the whole way is covered without one. */
const RouteLines: React.FC<{ itinerary: JourneyItinerary }> = ({ itinerary }) => {
  const rides = itinerary.legs.filter((leg) => leg.transit);
  if (rides.length === 0) {
    const bike = itinerary.legs.some(isBikeLeg);
    return (
      <span className="journey-lines">
        <LegModeIcon mode={bike ? 'BICYCLE' : 'WALK'} size={20} />
        {bike ? 'Cycle' : 'Walk'} {formatDistance(itinerary.legs.reduce((sum, leg) => sum + leg.distance, 0))}
      </span>
    );
  }
  return (
    <span className="journey-lines">
      {rides.map((leg, index) => (
        <span key={index} className="mobile-line mobile-line--small" style={{ backgroundColor: legColor(leg) }}>
          {leg.route?.shortName ?? <LegModeIcon mode={leg.mode} size={16} />}
        </span>
      ))}
    </span>
  );
};

const RouteSummary: React.FC<{ itinerary: JourneyItinerary; now: number; problem?: string | null }> = ({
  itinerary, now, problem,
}) => (
  <>
    <span className="journey-row__text">
      <RouteLines itinerary={itinerary} />
      <span className="journey-row__when">{leaveText(itinerary, now)}</span>
      {problem && (
        <span className="journey-row__problem">
          <AlertTriangle size={16} aria-hidden="true" /> {problem}
        </span>
      )}
    </span>
    <span className="mobile-row__time">{formatDuration(itinerary.duration)}</span>
  </>
);

/** The chosen route leg by leg: where to board, where to get off, and what could go wrong. */
const JourneySteps: React.FC<Pick<JourneySheetProps,
  'stale' | 'transfers' | 'alerts' | 'vehicleFor' | 'onSelectVehicle'> & { itinerary: JourneyItinerary }> = ({
  itinerary, stale, transfers, alerts, vehicleFor, onSelectVehicle,
}) => (
  <>
    {alerts.length > 0 && <AlertList alerts={alerts} />}
    <ol className="journey-steps">
      {itinerary.legs.map((leg, index) => {
        if (!leg.transit) {
          return (
            <li key={index}>
              <span className="journey-steps__mark"><LegModeIcon mode={leg.mode} size={20} /></span>
              <span className="journey-steps__text">
                {isBikeLeg(leg) ? 'Cycle' : 'Walk'} {formatDistance(leg.distance)}, {formatDuration(leg.duration)}
              </span>
            </li>
          );
        }
        const cancelled = journeyLegStatus(leg, false) === 'Cancelled';
        const transfer = transfers.find((t) => t.legIndex === index && t.risk !== 'normal');
        const vehicle = !stale && !cancelled ? vehicleFor(leg) : undefined;
        return (
          <li key={index}>
            <span className="mobile-line journey-steps__mark" style={{ backgroundColor: legColor(leg) }}>
              {leg.route?.shortName ?? <LegModeIcon mode={leg.mode} size={16} />}
            </span>
            <span className="journey-steps__text">
              <strong>
                {formatClock(leg.startTime)} {leg.from.name}
                {leg.from.platformCode && `, platform ${leg.from.platformCode}`}
              </strong>
              {leg.headsign && <span className="journey-steps__note">Towards {leg.headsign}</span>}
              {cancelled
                ? <span className="journey-steps__problem">Cancelled</span>
                : !stale && !leg.realtime && <span className="journey-steps__note">Timetable only</span>}
              {transfer && <span className="journey-steps__problem">{transfer.message}</span>}
              <span>Get off {formatClock(leg.endTime)} {leg.to.name}</span>
              {vehicle && onSelectVehicle && (
                <button type="button" className="m-sheet__link" onClick={() => onSelectVehicle(vehicle)}>
                  Show on the map
                </button>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  </>
);

/**
 * The journey planner on a phone. Picking a place takes the whole sheet, the
 * routes found leave the map in view above them, and the chosen one folds to a
 * bar with the lines, when to leave, when it arrives and how long it takes.
 */
export const JourneySheet: React.FC<JourneySheetProps> = ({
  picker, onCancelPicking, onEdit, onPickerShown, from, to, itineraries, selected, isSelected, onSelect,
  loading, error, onSearchAgain, streetModes, streetMode, onStreetMode, stale, cancelled, transfers, alerts,
  vehicleFor, onSelectVehicle, now, isCollapsed, onToggleCollapse, onClose,
}) => {
  const [showSteps, setShowSteps] = useState(false);
  const notice = useContext(MobileNoticeContext);
  const swipe = useSheetSwipe({
    onUp: isCollapsed ? onToggleCollapse : undefined,
    onDown: !isCollapsed && selected ? onToggleCollapse : undefined,
  });
  const picking = picker !== null;
  const folded = isCollapsed && !picking && selected !== null;

  useLayoutEffect(() => {
    if (picking) onPickerShown();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once each time the picker appears
  }, [picking]);

  const problem = cancelled ? 'Cancelled'
    : transfers.some((t) => t.risk === 'missed') ? 'A transfer may be missed'
    : transfers.some((t) => t.risk === 'tight') ? 'Tight transfer'
    : stale ? 'Not updating'
    : alerts.length > 0 ? 'Service alert'
    : null;

  const close = (
    <button type="button" className="sheet-icon-button" aria-label="Clear journey" onClick={onClose}>
      <X size={20} aria-hidden="true" />
    </button>
  );

  if (folded) {
    return (
      <MobileBar label="Journey">
        <div className="journey-bar m-sheet" {...swipe}>
          <div className="sheet-handle" onClick={onToggleCollapse} />
          <div className="m-sheet__head">
            <button type="button" className="journey-row" aria-label="Show all routes" onClick={onToggleCollapse}>
              <RouteSummary itinerary={selected} now={now} problem={problem} />
            </button>
            {close}
          </div>
        </div>
      </MobileBar>
    );
  }

  if (picking) {
    return (
      <section className="glass-panel m-sheet journey-sheet journey-sheet--picking" aria-label="Plan a journey">
        <div className="m-sheet__head">
          <div className="m-sheet__title"><h2>Where to?</h2></div>
          <button
            type="button"
            className="sheet-icon-button"
            aria-label={onCancelPicking ? 'Back to routes' : 'Close journey planner'}
            onClick={onCancelPicking ?? onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {picker}
      </section>
    );
  }

  const steps = showSteps && selected !== null;
  // A list that was fetched a while ago fills up with routes that have gone.
  const outdated = !loading && (error !== null || itineraries.some((it) => it.startTime < now - 60_000));

  return (
    <section className="glass-panel m-sheet journey-sheet" aria-label="Routes">
      <div className="m-sheet__grip" {...swipe}>
        <div className="sheet-handle" onClick={selected ? onToggleCollapse : undefined} />
        <div className="m-sheet__head">
          <button type="button" className="m-sheet__title journey-sheet__title" aria-label="Change places" onClick={onEdit}>
            <h2>To {to}</h2>
            <p>From {from}</p>
          </button>
          {close}
        </div>
      </div>
      {notice.sheet}

      <div className="m-sheet__body">
        {error && <p className="mobile-note" role="status">{error}</p>}
        {loading && itineraries.length === 0 && <p className="mobile-note" role="status">Finding routes…</p>}

        {steps ? (
          <JourneySteps
            itinerary={selected}
            stale={stale}
            transfers={transfers}
            alerts={alerts}
            vehicleFor={vehicleFor}
            onSelectVehicle={onSelectVehicle}
          />
        ) : itineraries.map((itinerary, index) => {
          const active = isSelected(itinerary);
          return (
            <button
              key={index}
              type="button"
              className="journey-row"
              aria-pressed={active}
              onClick={() => onSelect(index)}
            >
              <RouteSummary
                itinerary={active && selected ? selected : itinerary}
                now={now}
                problem={active ? problem : null}
              />
            </button>
          );
        })}
        {!steps && outdated && (
          <button type="button" className="m-sheet__link" onClick={onSearchAgain}>Search again</button>
        )}
      </div>

      {!steps && (
        <div className="sheet-chips journey-sheet__modes" role="group" aria-label="To and between stops">
          {streetModes.map(({ mode, label }) => (
            <button
              key={mode}
              type="button"
              className="sheet-chip"
              aria-pressed={streetMode === mode}
              onClick={() => onStreetMode(mode)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {selected && (
        <button type="button" className="m-sheet__foot" onClick={() => setShowSteps((shown) => !shown)}>
          {steps && <ChevronLeft size={18} aria-hidden="true" />}
          <span>{steps ? 'Back to routes' : 'Stops and transfers'}</span>
          {!steps && <ChevronRight size={18} aria-hidden="true" />}
        </button>
      )}
    </section>
  );
};
