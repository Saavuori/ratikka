import React, { useMemo } from 'react';
import { coverageMarks } from '../lib/replay';
import type { ReplayDayCoverage } from '../types';

export interface TimelapseTrackProps {
  cursor: number;
  range: { from: number; to: number };
  days: ReplayDayCoverage[] | null;
  retentionDays: number;
  onSeek: (ts: number) => void;
}

/** The scrubber, with the recorded stretches shaded behind it. */
export const TimelapseTrack: React.FC<TimelapseTrackProps> = ({ cursor, range, days, retentionDays, onSeek }) => {
  const marks = useMemo(() => coverageMarks(days, range), [days, range]);
  return (
    <div className="timelapse-panel__track">
      <div className="timelapse-panel__coverage" aria-hidden="true">
        {marks.map((mark) => (
          <span
            key={`${mark.left}-${mark.width}`}
            className="timelapse-panel__covered"
            style={{ left: `${mark.left}%`, width: `${Math.max(mark.width, 0.2)}%` }}
          />
        ))}
      </div>
      <input
        type="range"
        className="timelapse-panel__scrubber"
        min={range.from}
        max={range.to}
        step={60}
        value={Math.min(Math.max(cursor, range.from), range.to)}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label={`Position in the last ${retentionDays} days of history, Helsinki time`}
      />
    </div>
  );
};
