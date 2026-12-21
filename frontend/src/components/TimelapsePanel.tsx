import React from 'react';
import { Pause, Play, Radio } from 'lucide-react';
import { REPLAY_SKIPS, REPLAY_SPEEDS, skipTarget } from '../lib/replay';
import { formatAgo, formatCursor, replayNote } from '../lib/replayFormat';
import type { ReplayDayCoverage } from '../types';
import { TimelapseTrack } from './TimelapseTrack';

export interface TimelapsePanelProps {
  cursor: number;
  range: { from: number; to: number };
  playing: boolean;
  speed: number;
  loading: boolean;
  inGap: boolean;
  error: string | null;
  days: ReplayDayCoverage[] | null;
  retentionDays: number;
  onSeek: (ts: number) => void;
  onToggle: () => void;
  onSpeed: (speed: number) => void;
  onExit: () => void;
}

/**
 * The timelapse controls. Deliberately not part of the map's ordinary
 * furniture: this is a way to watch the city's past, which is a different thing
 * from watching it now, and it is reached through the version badge. While it
 * is open it is the only chrome on the map — the filters, chips, planner and
 * tab bar all belong to the live feed and stand down until it closes. Which is
 * also why the panel is built to take as little of the map as it can: three
 * short rows, no title of its own, no standing status line, and one way out
 * rather than two (the Live button, which says where it goes).
 */
export const TimelapsePanel: React.FC<TimelapsePanelProps> = ({
  cursor,
  range,
  playing,
  speed,
  loading,
  inGap,
  error,
  days,
  retentionDays,
  onSeek,
  onToggle,
  onSpeed,
  onExit,
}) => {
  const skipButton = (skip: (typeof REPLAY_SKIPS)[number]) => {
    const target = skipTarget(cursor, skip.seconds, range);
    return (
      <button
        key={skip.seconds}
        type="button"
        className="timelapse-panel__skip"
        onClick={() => onSeek(target)}
        // Already at that end of the history: nowhere for the skip to go.
        disabled={target === cursor}
        title={skip.title}
        aria-label={skip.title}
      >
        {skip.label}
      </button>
    );
  };

  // Only said when there is something to say. A permanent status line costs a
  // row of the map for a sentence nobody needs twice.
  const note = replayNote({ error, inGap, loading });

  return (
    <div className="timelapse-panel" role="group" aria-label="Timelapse playback">
      <div className="timelapse-panel__bar">
        <div className="timelapse-panel__transport" role="group" aria-label="Skip through history">
          {REPLAY_SKIPS.filter((skip) => skip.seconds < 0).map(skipButton)}
          <button
            type="button"
            className="timelapse-panel__play"
            onClick={onToggle}
            title={playing ? 'Pause' : 'Play'}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          {REPLAY_SKIPS.filter((skip) => skip.seconds > 0).map(skipButton)}
        </div>

        <button
          type="button"
          className="timelapse-panel__live"
          onClick={onExit}
          title="Return to the live map"
        >
          <Radio size={12} />
          Live
        </button>
      </div>

      <div className="timelapse-panel__speeds" role="group" aria-label="Playback speed">
        {REPLAY_SPEEDS.map((option) => (
          <button
            key={option}
            type="button"
            className={`timelapse-panel__speed${option === speed ? ' is-active' : ''}`}
            onClick={() => onSpeed(option)}
            aria-pressed={option === speed}
          >
            {option}×
          </button>
        ))}
      </div>

      <div className="timelapse-panel__timeline">
        <span className="timelapse-panel__when">
          <span className="timelapse-panel__clock">{formatCursor(cursor)}</span>
          <span className="timelapse-panel__ago">{formatAgo(cursor, range.to)}</span>
        </span>

        <TimelapseTrack cursor={cursor} range={range} days={days} retentionDays={retentionDays} onSeek={onSeek} />
      </div>

      {note && <div className="timelapse-panel__status">{note}</div>}
    </div>
  );
};
