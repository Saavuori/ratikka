import React, { useState } from 'react';
import { ChevronDown, ChevronUp, LocateFixed, Pause, Play, X } from 'lucide-react';
import { REPLAY_SKIPS, REPLAY_SPEEDS, skipTarget } from '../lib/replay';
import { formatAgo, formatCursor, replayNote } from '../lib/replayFormat';
import { getRouteColor } from '../lib/routeColors';
import { delayText } from '../lib/vehicleSheet';
import type { VehiclePosition } from '../types';
import { MobileBar } from './MobileBar';
import type { TimelapsePanelProps } from './TimelapsePanel';
import { TimelapseTrack } from './TimelapseTrack';

interface TimelapseSheetProps extends TimelapsePanelProps {
  /** The vehicle picked out of the replay, if any. */
  vehicle: VehiclePosition | null;
  headsign?: string;
  isFollowing: boolean;
  onToggleFollow: () => void;
  onCloseVehicle: () => void;
}

/** The skips next to play; the longer ones are with the speeds. */
const NEAR_SKIP_SECONDS = 600;

/**
 * The timelapse on a phone: the moment, the scrubber, play and ten minutes
 * either way. Speeds and longer skips are a tap away.
 */
export const TimelapseSheet: React.FC<TimelapseSheetProps> = ({
  cursor, range, playing, speed, loading, inGap, error, days, retentionDays, onSeek, onToggle, onSpeed, onExit,
  vehicle, headsign, isFollowing, onToggleFollow, onCloseVehicle,
}) => {
  const [more, setMore] = useState(false);
  const note = replayNote({ error, inGap, loading });

  const skipButton = (skip: (typeof REPLAY_SKIPS)[number]) => {
    const target = skipTarget(cursor, skip.seconds, range);
    return (
      <button
        key={skip.seconds}
        type="button"
        className="sheet-chip"
        aria-label={skip.title}
        disabled={target === cursor}
        onClick={() => onSeek(target)}
      >
        {skip.label}
      </button>
    );
  };
  const near = REPLAY_SKIPS.filter((skip) => Math.abs(skip.seconds) === NEAR_SKIP_SECONDS);
  const far = REPLAY_SKIPS.filter((skip) => Math.abs(skip.seconds) !== NEAR_SKIP_SECONDS);

  return (
    <MobileBar label="Replay">
      <div className="m-sheet replay-sheet">
        {vehicle && (
          <div className="m-sheet__head replay-sheet__vehicle">
            <span className="mobile-line mobile-line--large" style={{ backgroundColor: getRouteColor(vehicle.desi) }}>
              {vehicle.desi}
            </span>
            <div className="m-sheet__title">
              <h2>{headsign || `Line ${vehicle.desi}`}</h2>
              <p>{delayText(vehicle.dl)}</p>
            </div>
            <button
              type="button"
              className="sheet-icon-button"
              aria-label="Follow"
              aria-pressed={isFollowing}
              onClick={onToggleFollow}
            >
              <LocateFixed size={20} aria-hidden="true" />
            </button>
            <button type="button" className="sheet-icon-button" aria-label="Close vehicle" onClick={onCloseVehicle}>
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="m-sheet__head">
          <div className="m-sheet__title">
            <h2>{formatCursor(cursor)}</h2>
            <p role={note ? 'status' : undefined}>{note ?? formatAgo(cursor, range.to)}</p>
          </div>
          <button type="button" className="sheet-chip" onClick={onExit}>Back to live</button>
        </div>

        <TimelapseTrack cursor={cursor} range={range} days={days} retentionDays={retentionDays} onSeek={onSeek} />

        <div className="replay-sheet__controls">
          {skipButton(near[0])}
          <button type="button" className="replay-sheet__play" aria-label={playing ? 'Pause' : 'Play'} onClick={onToggle}>
            {playing ? <Pause size={22} aria-hidden="true" /> : <Play size={22} aria-hidden="true" />}
          </button>
          {skipButton(near[1])}
          <button
            type="button"
            className="sheet-chip replay-sheet__more"
            aria-label={`Speed ${speed}×, more controls`}
            aria-expanded={more}
            onClick={() => setMore((shown) => !shown)}
          >
            {speed}× {more ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}
          </button>
        </div>

        {more && (
          <>
            <div className="sheet-chips" role="group" aria-label="Playback speed">
              {REPLAY_SPEEDS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className="sheet-chip"
                  aria-pressed={option === speed}
                  onClick={() => onSpeed(option)}
                >
                  {option}×
                </button>
              ))}
            </div>
            <div className="sheet-chips" role="group" aria-label="Skip further">{far.map(skipButton)}</div>
          </>
        )}
      </div>
    </MobileBar>
  );
};
