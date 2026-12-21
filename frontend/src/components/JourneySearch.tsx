/* eslint-disable react-hooks/set-state-in-effect */
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Search, MapPin, Navigation, X, LocateFixed, ArrowRight, Bike, Footprints, ArrowUpDown, Loader2, ChevronLeft, ChevronRight, Minimize2 } from 'lucide-react';
import type { Alert, VehiclePosition, GeocodeResult, JourneyItinerary, JourneyEndpoint, JourneyStreetMode } from '../types';
import { fetchGeocode, fetchJourneyPlan, fetchJourneyMonitor } from '../lib/api';
import { useGeolocation } from '../hooks/useGeolocation';
import { usePersistedState } from '../hooks/usePersisted';
import { findJourneyVehicle } from '../lib/journeyVehicles';
import { chooseJourneyItinerary, findRefreshedItinerary, helsinkiDateTime, isBikeLeg, isJourneySourceStale, itineraryIdentity, journeyFetchedAt, journeyLegStatus, mergeMonitoredLegs, monitoredLegIds, nextOriginLookupGeneration, relevantJourneyAlerts, transferEstimates, JOURNEY_REFRESH_MS } from '../lib/journeyMonitor';
import { formatClock, formatDistance, formatDuration, legColor } from '../lib/journeyFormat';
import { JourneySheet } from './JourneySheet';
import { LegModeIcon } from './LegModeIcon';
import './JourneyMonitor.css';

export interface JourneySelection {
  from: JourneyEndpoint;
  to: JourneyEndpoint;
  itinerary: JourneyItinerary;
}

interface JourneySearchProps {
  /** Called whenever the highlighted itinerary (or origin/destination) changes. */
  onSelectionChange: (selection: JourneySelection | null) => void;
  /** Whether the planner is open. The parent owns it: a phone opens it from the home bar. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Folded to a summary, so the route stays on the map and in view (closing, by contrast, clears it). */
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /**
   * Hide the collapsed launcher (e.g. while a top-center vehicle card is shown).
   * On a phone it hides the open planner too, without clearing the journey:
   * something else has the bottom of the screen.
   */
  hidden?: boolean;
  isMobile: boolean;
  alerts?: Alert[];
  vehicles?: VehiclePosition[];
  onSelectVehicle?: (vehicle: VehiclePosition) => void;
}

const CURRENT_LOCATION_LABEL = 'Current location';

const STREET_MODES: { mode: JourneyStreetMode; label: string; icon: React.ReactNode }[] = [
  { mode: 'walk', label: 'Walk', icon: <Footprints size={14} /> },
  { mode: 'bike', label: 'Bike', icon: <Bike size={14} /> },
];

export const JourneySearch: React.FC<JourneySearchProps> = ({ onSelectionChange, open, onOpenChange, collapsed, onCollapsedChange: setCollapsed, hidden = false, isMobile, alerts = [], vehicles = [], onSelectVehicle }) => {
  const { coords, status: geoStatus, request: requestGeo } = useGeolocation();

  const [from, setFrom] = useState<JourneyEndpoint | null>(null);
  const [to, setTo] = useState<JourneyEndpoint | null>(null);
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');
  // Walking or the rider's own bike, to the stops and between them. Remembered:
  // someone who cycles tends to cycle every time.
  const [streetMode, setStreetMode] = usePersistedState<JourneyStreetMode>(
    'journeyStreetMode',
    'walk',
    (raw) => (raw === 'walk' || raw === 'bike' ? raw : null),
    (value) => value
  );

  const [activeField, setActiveField] = useState<'from' | 'to' | null>(null);
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);

  const [itineraries, setItineraries] = useState<JourneyItinerary[]>([]);
  const [selectedItinerary, setSelectedItinerary] = useState<JourneyItinerary | null>(null);
  const selectedRef = useRef<JourneyItinerary | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [monitorLoading, setMonitorLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [alternativesUpdatedAt, setAlternativesUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const [unavailable, setUnavailable] = useState(false);
  const [alternativesError, setAlternativesError] = useState<string | null>(null);

  const planAbortRef = useRef<AbortController | null>(null);
  const monitorAbortRef = useRef<AbortController | null>(null);
  const generationRef = useRef(0);
  const monitorGenerationRef = useRef(0);
  const originGenerationRef = useRef(0);
  const refreshTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const selectionCallback = useRef(onSelectionChange);
  const toInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { selectionCallback.current = onSelectionChange; }, [onSelectionChange]);
  // Read when a plan comes back, which must not run again for a turned phone.
  const showFirstRoute = useRef(() => {});
  useEffect(() => {
    showFirstRoute.current = () => {
      // A phone's list leaves the map in view above it; the desktop planner
      // covers the route, so it folds.
      if (isMobile) setActiveField(null);
      else setCollapsed(true);
    };
  }, [isMobile, setCollapsed]);

  const cancelPending = useCallback(() => {
    generationRef.current++;
    monitorGenerationRef.current++;
    originGenerationRef.current = nextOriginLookupGeneration(originGenerationRef.current, 'plan');
    planAbortRef.current?.abort();
    monitorAbortRef.current?.abort();
    if (refreshTimerRef.current) clearInterval(refreshTimerRef.current);
    setMonitorLoading(false);
  }, []);

  useEffect(() => () => {
    originGenerationRef.current = nextOriginLookupGeneration(originGenerationRef.current, 'unmount');
    cancelPending();
  }, [cancelPending]);

  // When opening, try to resolve the user's current location as the origin.
  useEffect(() => {
    if (!open) return;
    if (from) return;
    let active = true;
    const generation = originGenerationRef.current;
    requestGeo()
      .then((c) => {
        if (!active || generation !== originGenerationRef.current) return;
        setFrom({ name: CURRENT_LOCATION_LABEL, lat: c.lat, lon: c.lon });
        setFromText(CURRENT_LOCATION_LABEL);
      })
      .catch(() => {
        // Geolocation denied/unavailable — the user can type an origin instead.
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Focus the destination field once the panel is open.
  useEffect(() => {
    if (open && toInputRef.current) {
      toInputRef.current.focus();
    }
  }, [open]);

  // Debounced autocomplete for the active field. This effect alone owns the
  // suggestions: its cleanup cancels the lookup, and whenever there is nothing
  // to look up it clears them — so leaving a field, picking a place or closing
  // the panel needs no cancelling of its own, and planning a journey (which
  // runs side by side with typing) cannot throw away a lookup in flight.
  const activeQuery = activeField === 'from' ? fromText : activeField === 'to' ? toText : '';
  useEffect(() => {
    const q = activeQuery.trim();
    if (!open || collapsed || !activeField || q.length < 2 || q === CURRENT_LOCATION_LABEL) {
      setSuggestions([]);
      setSuggestLoading(false);
      return;
    }

    const controller = new AbortController();
    setSuggestLoading(true);
    const handle = setTimeout(() => {
      fetchGeocode(q, coords ?? undefined, controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return;
          setSuggestions(res.results);
        })
        .catch((err) => {
          if (!controller.signal.aborted && err?.name !== 'AbortError') setSuggestions([]);
        })
        .finally(() => { if (!controller.signal.aborted) setSuggestLoading(false); });
    }, 280);
    return () => { clearTimeout(handle); controller.abort(); };
  }, [activeQuery, activeField, coords, open, collapsed]);

  // Searching alternatives never replaces an existing selection.
  const runPlan = useCallback((f: JourneyEndpoint, t: JourneyEndpoint, street: JourneyStreetMode) => {
    planAbortRef.current?.abort();
    const generation = ++generationRef.current;
    const controller = new AbortController();
    planAbortRef.current = controller;
    setPlanLoading(true);
    setAlternativesError(null);
    // No date/time: the planner is a live board, so every plan leaves now.
    fetchJourneyPlan(f, t, street, controller.signal)
      .then((res) => {
        if (controller.signal.aborted || generation !== generationRef.current) return;
        const list = res.itineraries || [];
        setItineraries(list);
        const fetchedAt = journeyFetchedAt(res.fetchedAt, Date.now());
        setAlternativesUpdatedAt(fetchedAt);
        const previous = selectedRef.current;
        if (previous) {
          if (!list.length) setAlternativesError('No alternatives found right now.');
          return;
        }
        const next = list[0];
        if (next) {
          selectedRef.current = next;
          setSelectedItinerary(next);
          setUpdatedAt(fetchedAt);
          setUnavailable(false);
          setError(null);
          selectionCallback.current({ from: f, to: t, itinerary: next });
          // The point of planning is the route: show the first one at once. The
          // others are a step away, the details a tap.
          showFirstRoute.current();
        } else {
          setError('No routes found for this trip.');
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || generation !== generationRef.current || err?.name === 'AbortError') return;
        setAlternativesError('Could not find alternatives. Last known results retained. Please retry.');
      })
      .finally(() => {
        // An aborted plan must not clear the loading state of the newer
        // request that superseded it.
        if (!controller.signal.aborted && generation === generationRef.current) setPlanLoading(false);
      });
  }, []);

  const runMonitor = useCallback((f: JourneyEndpoint, t: JourneyEndpoint, street: JourneyStreetMode) => {
    const selected = selectedRef.current;
    if (!selected) return;
    monitorAbortRef.current?.abort();
    const generation = ++monitorGenerationRef.current;
    const controller = new AbortController();
    monitorAbortRef.current = controller;
    setMonitorLoading(true);
    const legIds = monitoredLegIds(selected);
    const request = legIds
      ? fetchJourneyMonitor(legIds, controller.signal).then(response => ({
        ...mergeMonitoredLegs(selected, response.legs),
        fetchedAt: response.fetchedAt,
      }))
      : fetchJourneyPlan(f, t, street, controller.signal).then(response => {
        const match = findRefreshedItinerary(selected, response.itineraries);
        return {
          itinerary: match ?? selected,
          missingLegIndexes: match ? [] : selected.legs.map((_, index) => index),
          fetchedAt: response.fetchedAt,
        };
      });
    request.then(result => {
      if (controller.signal.aborted || generation !== monitorGenerationRef.current) return;
      const missing = result.missingLegIndexes.length > 0;
      selectedRef.current = result.itinerary;
      setSelectedItinerary(result.itinerary);
      selectionCallback.current({ from: f, to: t, itinerary: result.itinerary });
      setUnavailable(missing);
      if (!missing) {
        setUpdatedAt(journeyFetchedAt(result.fetchedAt, Date.now()));
        setError(null);
      } else {
        setError(itineraryIdentity(selected)
          ? 'Some selected legs are unavailable. Last known values retained; this does not mean they are cancelled. Journey estimates are stale.'
          : 'This itinerary has no reliable trip identity. Last known results retained; choose an alternative explicitly.');
      }
    }).catch(err => {
      if (controller.signal.aborted || generation !== monitorGenerationRef.current || err?.name === 'AbortError') return;
      setError('Could not refresh this journey. Last known results retained. Please retry.');
    }).finally(() => {
      if (!controller.signal.aborted && generation === monitorGenerationRef.current) setMonitorLoading(false);
    });
  }, []);

  useEffect(() => {
    selectedRef.current = null;
    setSelectedItinerary(null);
    setItineraries([]);
    setUpdatedAt(null);
    setAlternativesUpdatedAt(null);
    setUnavailable(false);
    setError(null);
    setAlternativesError(null);
    setPlanLoading(false);
    selectionCallback.current(null);
    if (open && from && to) runPlan(from, to, streetMode);
    return cancelPending;
  }, [from, to, open, streetMode, runPlan, cancelPending]);

  useEffect(() => {
    if (!open || !selectedItinerary) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [open, selectedItinerary]);

  useEffect(() => {
    if (!open || !selectedItinerary || !from || !to) return;
    const timer = setInterval(() => runMonitor(from, to, streetMode), JOURNEY_REFRESH_MS);
    refreshTimerRef.current = timer;
    return () => clearInterval(timer);
  }, [open, selectedItinerary, from, to, streetMode, runMonitor]);

  const handlePickSuggestion = (field: 'from' | 'to', s: GeocodeResult) => {
    originGenerationRef.current = nextOriginLookupGeneration(originGenerationRef.current, field);
    cancelPending();
    const endpoint: JourneyEndpoint = { name: s.name || s.label, lat: s.lat, lon: s.lon };
    if (field === 'from') {
      setFrom(endpoint);
      setFromText(endpoint.name);
    } else {
      setTo(endpoint);
      setToText(endpoint.name);
    }
    // A phone asks for one place at a time: with nowhere to start from, that is next.
    setActiveField(isMobile && field === 'to' && !from ? 'from' : null);
  };

  const handleUseCurrentLocation = () => {
    const generation = nextOriginLookupGeneration(originGenerationRef.current, 'location');
    originGenerationRef.current = generation;
    requestGeo()
      .then((c) => {
        if (generation !== originGenerationRef.current) return;
        cancelPending();
        setFrom({ name: CURRENT_LOCATION_LABEL, lat: c.lat, lon: c.lon });
        setFromText(CURRENT_LOCATION_LABEL);
        setActiveField(null);
      })
      .catch(() => {
        if (generation !== originGenerationRef.current) return;
        setError('Location unavailable. Please type a starting point.');
      });
  };

  const handleSwap = () => {
    originGenerationRef.current = nextOriginLookupGeneration(originGenerationRef.current, 'swap');
    cancelPending();
    setFrom(to);
    setTo(from);
    setFromText(toText);
    setToText(fromText);
    // The open field's text just changed under it; its old suggestions are for
    // the other place.
    setSuggestions([]);
  };

  const handleSelectItinerary = (idx: number) => {
    const candidate = itineraries[idx];
    if (!from || !to || !candidate) return;
    const current = selectedRef.current
      ? { itinerary: selectedRef.current, updatedAt, unavailable, error } : null;
    const next = chooseJourneyItinerary(current, candidate, alternativesUpdatedAt, alternativesError);
    if (next === current) {
      setCollapsed(true);
      return;
    }
    planAbortRef.current?.abort();
    monitorAbortRef.current?.abort();
    generationRef.current++;
    monitorGenerationRef.current++;
    setPlanLoading(false);
    setMonitorLoading(false);
    selectedRef.current = next.itinerary;
    setSelectedItinerary(next.itinerary);
    setUpdatedAt(next.updatedAt);
    setUnavailable(next.unavailable);
    setError(next.error);
    onSelectionChange({ from, to, itinerary: next.itinerary });
    // Collapse to the summary bar once a route is chosen, so the highlighted
    // route on the map is not hidden behind the list it was picked from.
    setCollapsed(true);
  };

  const resetAll = () => {
    originGenerationRef.current = nextOriginLookupGeneration(originGenerationRef.current, 'close');
    cancelPending();
    setFrom(null);
    setTo(null);
    setFromText('');
    setToText('');
    setItineraries([]);
    selectedRef.current = null;
    setSelectedItinerary(null);
    setActiveField(null);
    setError(null);
    onSelectionChange(null);
  };

  const handleClose = () => {
    resetAll();
    setCollapsed(false);
    onOpenChange(false);
  };

  const ageSeconds = updatedAt === null ? null : Math.max(0, Math.floor((now - updatedAt) / 1000));
  const stale = unavailable || !!error || isJourneySourceStale(updatedAt, now);
  const transfers = selectedItinerary ? transferEstimates(selectedItinerary) : [];
  const journeyAlerts = selectedItinerary ? relevantJourneyAlerts(selectedItinerary, alerts) : [];
  const cancelled = selectedItinerary?.legs.some(leg => journeyLegStatus(leg, false) === 'Cancelled');
  const isSelected = (it: JourneyItinerary) => !!selectedItinerary && (it === selectedItinerary ||
    (!!itineraryIdentity(it) && itineraryIdentity(it) === itineraryIdentity(selectedItinerary)));
  const selectedIndex = itineraries.findIndex(isSelected);
  const warnings = !!cancelled || transfers.some(t => t.risk !== 'normal') || journeyAlerts.length > 0;
  const monitorSummary = `${stale ? 'Stale · ' : ''}${ageSeconds === null ? 'Update time unavailable' : `Updated ${ageSeconds}s ago`}`;

  // Compact row of mode/route chips shared by the results list and summary bar.
  // The bar leaves out the walks between the rides: they are drawn on the map,
  // and on a long trip they cost the line numbers their room.
  const renderLegChips = (it: JourneyItinerary, ridesOnly = false) => {
    const legs = ridesOnly && it.legs.some((leg) => leg.transit) ? it.legs.filter((leg) => leg.transit) : it.legs;
    return (
      <div className="journey-legs">
        {legs.map((leg, li) => {
          const isLast = li === legs.length - 1;
          return (
            <React.Fragment key={li}>
              <span
                className="journey-leg-chip"
                style={{
                  backgroundColor: leg.transit ? legColor(leg) : 'transparent',
                  color: leg.transit ? '#fff' : 'var(--text-secondary)',
                  // Dashed for a walk and solid for a ride, as on the map.
                  border: leg.transit ? 'none' : `1px ${isBikeLeg(leg) ? 'solid' : 'dashed'} var(--border-button-hover)`,
                }}
              >
                <LegModeIcon mode={leg.mode} />
                {leg.transit && <span className="journey-leg-label">{leg.route?.shortName}</span>}
              </span>
              {!isLast && <span className="journey-leg-sep">›</span>}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  if (!open) {
    // On a phone the home bar is the way in.
    if (hidden || isMobile) return null;
    return (
      <button
        className="journey-launcher"
        onClick={() => onOpenChange(true)}
        aria-label="Plan a journey"
      >
        <Search size={16} />
        <span>Where to?</span>
      </button>
    );
  }

  const renderField = (field: 'from' | 'to') => {
    const isFrom = field === 'from';
    const value = isFrom ? fromText : toText;
    const setValue = isFrom ? setFromText : setToText;
    const clearEndpoint = () => {
      originGenerationRef.current = nextOriginLookupGeneration(originGenerationRef.current, field);
      if (isFrom) setFrom(null);
      else setTo(null);
    };

    return (
      <div className="journey-field">
        <span className="journey-field-icon" style={{ color: isFrom ? 'var(--accent-green)' : 'var(--accent-coral)' }}>
          {isFrom ? <Navigation size={15} /> : <MapPin size={15} />}
        </span>
        <input
          ref={isFrom ? undefined : toInputRef}
          className="journey-input"
          type="text"
          placeholder={isFrom ? 'Choose starting point' : 'Choose destination'}
          value={value}
          onChange={(e) => {
            cancelPending();
            setValue(e.target.value);
            clearEndpoint();
          }}
          onFocus={() => setActiveField(field)}
        />
        {value && (
          <button
            className="journey-field-clear"
            aria-label="Clear"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              cancelPending();
              setValue('');
              clearEndpoint();
              setActiveField(field);
            }}
          >
            <X size={13} />
          </button>
        )}
      </div>
    );
  };

  const showSuggestions = activeField !== null && (suggestions.length > 0 || suggestLoading || activeField === 'from');

  const fieldRows = (
    <div className="journey-fields">
      <div className="journey-fields-stack">
        {renderField('from')}
        {renderField('to')}
      </div>
      <button className="journey-swap" onClick={handleSwap} aria-label="Swap origin and destination" title="Swap">
        <ArrowUpDown size={14} />
      </button>
    </div>
  );

  const suggestionList = showSuggestions && (
    <div className="journey-suggestions">
      {activeField === 'from' && (
        <button className="journey-suggestion current-loc" onClick={handleUseCurrentLocation}>
          <LocateFixed size={15} style={{ color: 'var(--accent-blue)' }} />
          <span className="journey-suggestion-name">
            {geoStatus === 'locating' ? 'Locating…' : 'Use current location'}
          </span>
        </button>
      )}
      {suggestLoading && suggestions.length === 0 && (
        <div className="journey-suggestion muted">
          <Loader2 size={14} className="spin" /> Searching…
        </div>
      )}
      {suggestions.map((s) => (
        <button
          key={s.id + s.lat + s.lon}
          className="journey-suggestion"
          onClick={() => handlePickSuggestion(activeField!, s)}
        >
          <MapPin size={14} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
          <span className="journey-suggestion-text">
            <span className="journey-suggestion-name">{s.name}</span>
            {s.locality && s.locality !== s.name && (
              <span className="journey-suggestion-locality">{s.locality}</span>
            )}
          </span>
        </button>
      ))}
    </div>
  );

  if (isMobile) {
    if (hidden) return null;
    // The places are picked first, and again when the reader goes back to them.
    const picking = !from || !to || activeField !== null;
    return (
      <JourneySheet
        picker={picking ? (
          <>
            {fieldRows}
            {error && !selectedItinerary && <p className="mobile-note" role="status">{error}</p>}
            {suggestionList}
          </>
        ) : null}
        onCancelPicking={from && to ? () => setActiveField(null) : undefined}
        onEdit={() => setActiveField('to')}
        onPickerShown={() => toInputRef.current?.focus()}
        from={from?.name === CURRENT_LOCATION_LABEL ? 'your location' : from?.name ?? ''}
        to={to?.name ?? ''}
        itineraries={itineraries}
        selected={selectedItinerary}
        isSelected={isSelected}
        onSelect={handleSelectItinerary}
        loading={planLoading}
        error={error ?? alternativesError}
        onSearchAgain={() => { if (from && to) runPlan(from, to, streetMode); }}
        streetModes={STREET_MODES}
        streetMode={streetMode}
        onStreetMode={setStreetMode}
        stale={stale}
        cancelled={!!cancelled}
        transfers={transfers}
        alerts={journeyAlerts}
        vehicleFor={(leg) => findJourneyVehicle(leg, vehicles, now)}
        onSelectVehicle={onSelectVehicle}
        now={now}
        isCollapsed={collapsed}
        onToggleCollapse={() => setCollapsed(!collapsed)}
        onClose={handleClose}
      />
    );
  }

  // Collapsed summary bar: the route and when it runs, and nothing else unless
  // something is wrong. The arrows step through the other routes in place; a
  // tap on the route opens the planner. Closing (X) clears the journey.
  if (collapsed) {
    const stepTo = (idx: number) => { if (itineraries[idx]) handleSelectItinerary(idx); };
    return (
      <div className="journey-collapsed-bar">
        {selectedItinerary && itineraries.length > 1 && (
          <button
            className="journey-collapsed-step"
            onClick={() => stepTo(selectedIndex - 1)}
            disabled={selectedIndex <= 0}
            aria-label="Previous route"
            title="Previous route"
          >
            <ChevronLeft size={16} />
          </button>
        )}
        <button
          className="journey-collapsed-main"
          onClick={() => setCollapsed(false)}
          aria-label="Expand journey planner"
        >
          {selectedItinerary ? (
            <span className="journey-collapsed-body">
              <span className="journey-collapsed-route">
                {renderLegChips(selectedItinerary, true)}
                <span className="journey-collapsed-dur">{formatDuration(selectedItinerary.duration)}</span>
              </span>
              <span className={`journey-monitor-summary ${stale || warnings ? 'warning' : ''}`}>
                {formatClock(selectedItinerary.startTime)}–{formatClock(selectedItinerary.endTime)}
                {itineraries.length > 1 && selectedIndex >= 0 && ` · ${selectedIndex + 1}/${itineraries.length}`}
                {stale && ' · Stale'}
                {cancelled ? ' · Cancelled — tap' : warnings && ' · Warnings — tap'}
              </span>
            </span>
          ) : (
            <>
              <Search size={15} style={{ color: 'var(--accent-green)' }} />
              <span className="journey-collapsed-label">{to?.name || 'Plan a journey'}</span>
            </>
          )}
        </button>
        {selectedItinerary && itineraries.length > 1 && (
          <button
            className="journey-collapsed-step"
            onClick={() => stepTo(selectedIndex + 1)}
            disabled={selectedIndex >= itineraries.length - 1}
            aria-label="Next route"
            title="Next route"
          >
            <ChevronRight size={16} />
          </button>
        )}
        <button className="journey-collapsed-close" onClick={handleClose} aria-label="Clear journey">
          <X size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className="glass-panel journey-panel">
      <div className="journey-header">
        <h2 className="journey-title">
          <Search size={15} /> Plan a journey
        </h2>
        <div className="journey-header-actions">
          <button
            className="journey-close"
            onClick={() => setCollapsed(true)}
            aria-label="Minimize journey planner"
            title="Minimize to see the map"
          >
            <Minimize2 size={15} />
          </button>
          <button className="journey-close" onClick={handleClose} aria-label="Close journey planner" title="Clear journey">
            <X size={16} />
          </button>
        </div>
      </div>

      {fieldRows}

      <div className="journey-street-modes" role="group" aria-label="To and between stops">
        {STREET_MODES.map(({ mode, label, icon }) => (
          <button
            key={mode}
            type="button"
            className="journey-street-mode"
            aria-pressed={streetMode === mode}
            onClick={() => setStreetMode(mode)}
          >
            {icon} {label}
          </button>
        ))}
      </div>

      {suggestionList}

      {/* Results */}
      {!showSuggestions && (
        <div className="journey-results">
          {(planLoading || monitorLoading) && (
            <div className="journey-status">
              <Loader2 size={16} className="spin" /> {selectedItinerary ? 'Refreshing predictions…' : 'Finding routes…'}
            </div>
          )}
          {error && <div className="journey-status error" role="status">{error}</div>}
          {alternativesError && <div className="journey-status error" role="status">{alternativesError}</div>}
          {cancelled && <div className="journey-status error" role="status">Cancellation reported. Check alternatives before travelling.</div>}
          {!planLoading && !error && itineraries.length === 0 && (
            <div className="journey-status muted">
              Pick a destination to see routes that take you there.
            </div>
          )}
          {from && to && (
            <div className="journey-alternatives-head">
              <h3 className="journey-alternatives-title">{itineraries.length > 0 ? 'Routes' : ''}</h3>
              <button className="journey-refresh" disabled={planLoading} onClick={() => runPlan(from, to, streetMode)}>
                Find alternatives
              </button>
            </div>
          )}
          {itineraries.map((it, idx) => {
              const transitLegs = it.legs.filter((l) => l.transit);
              return (
                <button
                  key={idx}
                  className={`journey-itinerary ${isSelected(it) ? 'active' : ''}`}
                  onClick={() => handleSelectItinerary(idx)}
                >
                  <div className="journey-itinerary-top">
                    <span className="journey-itinerary-time">
                      {formatClock(it.startTime)} <ArrowRight size={11} /> {formatClock(it.endTime)}
                    </span>
                    <span className="journey-itinerary-duration">{formatDuration(it.duration)}</span>
                  </div>
                  {renderLegChips(it)}
                  {transitLegs.length > 0 ? (
                    <div className="journey-itinerary-meta">
                      Board at <strong>{transitLegs[0].from.name}</strong>
                      {it.transfers > 0 && ` · ${it.transfers} transfer${it.transfers > 1 ? 's' : ''}`}
                    </div>
                  ) : (
                    // No ride to board: how far it is is what is left to say.
                    <div className="journey-itinerary-meta">
                      {it.legs.some(isBikeLeg) ? 'Cycle' : 'Walk'} <strong>{formatDistance(it.legs.reduce((sum, leg) => sum + leg.distance, 0))}</strong> all the way
                    </div>
                  )}
                </button>
              );
            })}
          {selectedItinerary && from && to && (
            // The leg-by-leg monitoring is folded away by default: it is long,
            // and open it pushes the routes (and on a phone, the map) aside.
            // Anything that needs attention is still named in its summary.
            <details className="journey-monitor" aria-label="Selected journey monitoring">
              <summary>
                <strong>Journey details</strong>
                <span className={stale ? 'warning' : ''}> · {monitorSummary}</span>
                {(transfers.some(t => t.risk !== 'normal') || journeyAlerts.length > 0) && <span className="warning"> · Warnings</span>}
              </summary>
              <p>Automatic refresh every 20s. Predictions and transfer margins are estimates, not guaranteed connections.</p>
              <button className="journey-refresh" disabled={monitorLoading} onClick={() => runMonitor(from, to, streetMode)}>
                Refresh predictions
              </button>
              {selectedItinerary.legs.map((leg, index) => {
                const vehicle = leg.transit && !stale && journeyLegStatus(leg, false) !== 'Cancelled'
                  ? findJourneyVehicle(leg, vehicles, now) : undefined;
                return (
                  <div className="journey-monitored-leg" key={index}>
                    <strong>{leg.transit ? `${leg.route?.shortName ?? leg.mode} ${leg.headsign ?? ''}` : isBikeLeg(leg) ? 'Bike' : 'Walk'}</strong>
                    {leg.transit && <span className="journey-prediction-status">{journeyLegStatus(leg, stale)}{stale && journeyLegStatus(leg, false) === 'Cancelled' ? ' · Stale' : ''}</span>}
                    <div>{leg.transit ? 'Board' : 'Leave'} {leg.from.name} · {formatClock(leg.startTime)}
                      {leg.from.platformCode && ` · Platform ${leg.from.platformCode}`}
                    </div>
                    <div>Arrive {leg.to.name} · {formatClock(leg.endTime)}
                      {helsinkiDateTime(leg.endTime).date !== helsinkiDateTime(leg.startTime).date && ` (${helsinkiDateTime(leg.endTime).date})`}
                      {leg.to.platformCode && ` · Platform ${leg.to.platformCode}`}
                    </div>
                    {leg.transit && (vehicle && onSelectVehicle
                      ? <button onClick={() => onSelectVehicle(vehicle)}>Show this live vehicle</button>
                      : <small>No reliable live vehicle match{stale ? ' while predictions are stale' : ' — the exact trip may not be reporting yet'}.</small>)}
                  </div>
                );
              })}
              {transfers.map(transfer => (
                <p key={transfer.legIndex} className={transfer.risk !== 'normal' ? 'warning' : ''}>
                  Connection to {selectedItinerary.legs[transfer.legIndex].route?.shortName ?? selectedItinerary.legs[transfer.legIndex].mode}: {transfer.message}
                </p>
              ))}
              {journeyAlerts.length > 0 && <h4>Alerts affecting this journey</h4>}
              {journeyAlerts.map((alert, index) => (
                <div className="journey-alert warning" key={index}>
                  <strong>{alert.headerText}</strong>
                  <p>{alert.descriptionText}</p>
                </div>
              ))}
            </details>
          )}
        </div>
      )}
    </div>
  );
};
