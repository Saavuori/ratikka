import React, { useState } from 'react';
import type { VehiclePosition, TripDetailsResponse, Alert } from '../types';
import { AlertTriangle, Loader2, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Activity, Gauge, Cpu, ExternalLink } from 'lucide-react';
import { usePanelSwipe } from '../hooks/usePanelSwipe';
import { getRouteColor, getModeAccent } from '../lib/routeColors';
import { tripProgress } from '../lib/nextStop';
import { delayColor } from '../lib/trip';
import { useLastSeenStop } from '../hooks/useLastSeenStop';
import { VehicleDiagnostics, VehicleTelemetry } from './VehicleTechnical';
import './tramPopup.css';

interface TramPopupProps {
  tram: VehiclePosition;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  alerts: Alert[];
  tripDetails: TripDetailsResponse | null;
  loading: boolean;
  error: string | null;
  /** Every vehicle on the map, for the ones running either side of this one. */
  vehicles: Record<string, VehiclePosition>;
  onSelectVehicle: (veh: string) => void;
}

export const TramPopup: React.FC<TramPopupProps> = ({
  tram,
  isCollapsed,
  onToggleCollapse,
  alerts = [],
  tripDetails,
  loading,
  error,
  vehicles,
  onSelectVehicle,
}) => {
  // Which trip the intermediate stops are expanded for, so a new trip opens
  // with them folded again.
  const [expandedStopsTrip, setExpandedStopsTrip] = useState<string | null>(null);
  const showAllStops = expandedStopsTrip === tram.tripId;
  const lastStopId = useLastSeenStop(tram);
  const [activeTab, setActiveTab] = useState<'telemetry' | 'schedule' | 'diagnostics'>('telemetry');

  const relevantAlerts = alerts.filter(alert =>
    alert.entities?.some(entity =>
      (entity.type === 'Route' && (entity.gtfsId === tram.route || entity.shortName === tram.desi))
    )
  );

  const swipe = usePanelSwipe('right', isCollapsed, onToggleCollapse);

  // Where the tram has got to along the trip. The feed reports the stop it is
  // running to on every message, so this is read rather than inferred; see
  // tripProgress for what happens on the rare message that names none.
  const getStopIndices = () =>
    tripProgress(tram, tripDetails?.stops, { lastSeenStopId: lastStopId });

  return (
    <div
      className={`glass-panel detail-popup ${isCollapsed ? 'collapsed' : ''}`}
      style={{ display: 'flex', flexDirection: 'column', pointerEvents: 'auto' }}
      {...swipe}
      onClick={() => {
        if (isCollapsed) {
          onToggleCollapse();
        }
      }}
    >
      {/* Collapse/Expand Toggle Tab */}
      <button
        className="detail-toggle-tab"
        onClick={onToggleCollapse}
        aria-label={isCollapsed ? 'Show Schedule' : 'Hide Schedule'}
      >
        <span className="icon-desktop">
          {isCollapsed ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </span>
      </button>

      {/* Header */}
      <div className="panel-header" style={{ padding: '0 0 10px 0', borderBottom: '1px solid rgba(255, 255, 255, 0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            className="desi-circle"
            style={{ backgroundColor: getRouteColor(tram.desi), borderColor: getRouteColor(tram.desi), color: '#ffffff' }}
          >
            {tram.desi}
          </div>
          <div>
            <h2 style={{ fontSize: '0.8rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              {tripDetails?.headsign ? `→ ${tripDetails.headsign}` : `Line ${tram.desi}`}
            </h2>
            <p className="panel-subtitle" style={{ marginTop: '1px' }}>
              {tripDetails?.route.longName || 'Loading route…'}
            </p>
          </div>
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
          >
            <ChevronRight size={16} />
          </button>
        )}
      </div>

      {/* Service Alert Warnings */}
      {relevantAlerts.length > 0 && (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          marginTop: '10px',
          marginBottom: '6px'
        }}>
          {relevantAlerts.map((alert, idx) => {
            const severityColor =
              alert.severityLevel === 'SEVERE'
                ? '#ef4444'
                : alert.severityLevel === 'WARNING'
                ? '#f59e0b'
                : '#3b82f6';
            return (
              <div
                key={idx}
                style={{
                  background: 'rgba(239, 68, 68, 0.04)',
                  border: '1px solid rgba(239, 68, 68, 0.12)',
                  borderLeft: `3px solid ${severityColor}`,
                  padding: '8px 10px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                }}
              >
                <AlertTriangle size={14} style={{ color: severityColor, flexShrink: 0, marginTop: '2px' }} />
                <div style={{ flex: 1 }}>
                  <h4 style={{ margin: 0, fontSize: '0.65rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {alert.headerText}
                  </h4>
                  <p style={{ margin: '2px 0 0 0', fontSize: '0.6rem', color: '#94a3b8', lineHeight: 1.3 }}>
                    {alert.descriptionText}
                  </p>
                  {alert.url && (
                    <a
                      href={alert.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '2px',
                        color: '#38bdf8',
                        textDecoration: 'none',
                        marginTop: '4px',
                        fontWeight: 600,
                        fontSize: '0.55rem',
                      }}
                    >
                      Official Info <ExternalLink size={8} />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Overengineered Tabs Navigation */}
      <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)', marginBottom: '12px', marginTop: '6px' }}>
        <button 
          onClick={() => setActiveTab('telemetry')} 
          style={{
            flex: 1, padding: '8px 4px', background: 'none', border: 'none',
            borderBottom: activeTab === 'telemetry' ? `2px solid ${getModeAccent(tram.mode)}` : '2px solid transparent',
            color: activeTab === 'telemetry' ? 'var(--text-primary)' : '#64748b',
            fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px'
          }}
        >
          <Gauge size={11} />
          Telemetry
        </button>
        <button 
          onClick={() => setActiveTab('schedule')} 
          style={{
            flex: 1, padding: '8px 4px', background: 'none', border: 'none',
            borderBottom: activeTab === 'schedule' ? `2px solid ${getModeAccent(tram.mode)}` : '2px solid transparent',
            color: activeTab === 'schedule' ? 'var(--text-primary)' : '#64748b',
            fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px'
          }}
        >
          <Activity size={11} />
          Schedule
        </button>
        <button 
          onClick={() => setActiveTab('diagnostics')} 
          style={{
            flex: 1, padding: '8px 4px', background: 'none', border: 'none',
            borderBottom: activeTab === 'diagnostics' ? `2px solid ${getModeAccent(tram.mode)}` : '2px solid transparent',
            color: activeTab === 'diagnostics' ? 'var(--text-primary)' : '#64748b',
            fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px'
          }}
        >
          <Cpu size={11} />
          Diagnostics
        </button>
      </div>

      {/* Main Tab Area */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        
        {/* TELEMETRY TAB */}
        {activeTab === 'telemetry' && (
          <VehicleTelemetry tram={tram} tripDetails={tripDetails} vehicles={vehicles} onSelectVehicle={onSelectVehicle}>
            {/* Stop Callout (always visible under telemetry for context) */}
            {!loading && !error && tripDetails && (() => {
              const { currentStopIndex, nextStopIndex } = getStopIndices();
              const isStopped = tram.drst === 1;

              // Nothing to say only when neither stop could be established. A
              // vehicle heading for the trip's very first stop has no stop
              // behind it, and that is an answer, not a blank.
              if (currentStopIndex === -1 && nextStopIndex === -1) return null;

              const currentStop = isStopped && currentStopIndex !== -1 ? tripDetails.stops[currentStopIndex] : null;
              const nextStop = nextStopIndex !== -1 ? tripDetails.stops[nextStopIndex] : null;

              return (
                <div className={`next-stop-callout ${isStopped ? 'stopped' : 'moving'}`} style={{ marginBottom: 0, padding: '10px 14px' }}>
                  {isStopped && currentStop && (
                    <div className="callout-main">
                      <div>
                        <span style={{ fontSize: '0.55rem', textTransform: 'uppercase', fontWeight: 800, color: '#f59e0b', display: 'block', letterSpacing: '0.05em' }}>
                          At stop
                        </span>
                        <span className="callout-val" style={{ fontSize: '0.8rem' }}>{currentStop.name}</span>
                      </div>
                    </div>
                  )}

                  {nextStop && (
                    <div className={isStopped ? 'next-stop-sub' : 'callout-main'} style={{ borderTop: isStopped ? '1px solid rgba(255,255,255,0.04)' : 'none', paddingTop: isStopped ? '6px' : 0 }}>
                      <div>
                        <span style={{ fontSize: '0.55rem', textTransform: 'uppercase', fontWeight: 800, color: 'var(--accent-green)', display: 'block', letterSpacing: '0.05em' }}>
                          Next stop
                        </span>
                        <span className="callout-val next-name" style={{ fontSize: '0.8rem' }}>{nextStop.name}</span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span style={{ fontSize: '0.55rem', textTransform: 'uppercase', fontWeight: 700, color: '#64748b', display: 'block' }}>ETA</span>
                        <span className="callout-val next-eta" style={{ fontSize: '0.85rem' }}>{nextStop.realtimeArrival}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </VehicleTelemetry>
        )}

        {/* SCHEDULE TAB */}
        {activeTab === 'schedule' && (
          <div>
            {/* Loading */}
            {loading && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '36px 0', gap: '12px', color: '#94a3b8' }}>
                <Loader2 className="animate-spin" style={{ color: '#34d399' }} size={22} />
                <span style={{ fontSize: '0.7rem' }}>Loading schedule…</span>
              </div>
            )}

            {/* Error */}
            {error && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '24px 0', gap: '8px', color: '#ef4444', textAlign: 'center' }}>
                <AlertTriangle size={22} />
                <span style={{ fontSize: '0.7rem', fontWeight: 600 }}>{error}</span>
              </div>
            )}

            {/* Stop Timeline */}
            {!loading && !error && tripDetails && (() => {
              const { currentStopIndex, nextStopIndex } = getStopIndices();
              const isStopped = tram.drst === 1;

              // The timeline starts where the tram is: the stop it is standing
              // at, or the one it is running to. With neither established there
              // is no cut to make, so the whole trip is listed.
              const from = isStopped && currentStopIndex !== -1 ? currentStopIndex : nextStopIndex;
              const upcomingStops = tripDetails.stops
                .map((stop, idx) => ({ ...stop, originalIdx: idx }))
                .filter((stop) => from === -1 || stop.originalIdx >= from);

              if (upcomingStops.length === 0) {
                return (
                  <div style={{ fontSize: '0.75rem', color: '#64748b', textAlign: 'center', padding: '12px 0' }}>
                    End of line
                  </div>
                );
              }

              const stopsToRender = showAllStops ? upcomingStops : [upcomingStops[upcomingStops.length - 1]];

              return (
                <div className="timeline-container" style={{ marginTop: '4px' }}>
                  {upcomingStops.length > 1 && (
                    <button
                      onClick={() => setExpandedStopsTrip(showAllStops ? null : tram.tripId)}
                      style={{
                        width: '100%',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: '1px solid var(--border-glow)',
                        background: 'var(--bg-button)',
                        color: 'var(--text-secondary)',
                        fontSize: '0.65rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        marginBottom: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px'
                      }}
                    >
                      {showAllStops ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      {showAllStops ? 'Hide stops' : `Show all intermediate stops (${upcomingStops.length - 1})`}
                    </button>
                  )}

                  <div className="timeline-list">
                    {stopsToRender.map((stop) => {
                      const idx = stop.originalIdx;
                      const isCurrent = idx === currentStopIndex && isStopped;
                      const isNext = idx === nextStopIndex;
                      const isUpcoming = !isCurrent && !isNext;

                      let itemClass = 'timeline-item';
                      if (isCurrent) itemClass += ' active current';
                      else if (isNext) itemClass += ' active next';
                      else if (isUpcoming) itemClass += ' upcoming';

                      return (
                        <div key={idx} className={itemClass}>
                          <span className="timeline-dot" />
                          <div className="timeline-stop-info">
                            <h4 className="timeline-stop-name">{stop.name}</h4>
                            {(isCurrent || isNext || !showAllStops) && (
                              <span className="timeline-stop-code">{stop.code}</span>
                            )}
                          </div>
                          <div className="timeline-time-info">
                            <span className="timeline-time">{stop.realtimeArrival}</span>
                            {stop.delay !== 0 && (
                              <span className="timeline-delay" style={{ color: delayColor(stop.delay) }}>
                                {stop.delay < 0 ? '-' : '+'}{Math.round(Math.abs(stop.delay) / 60)}m
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* DIAGNOSTICS TAB */}
        {activeTab === 'diagnostics' && (
          <VehicleDiagnostics tram={tram} />
        )}

      </div>
    </div>
  );
};
