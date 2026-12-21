const HELSINKI = 'Europe/Helsinki';

/** The moment the scrubber is on, in the city's own time rather than the viewer's. */
export function formatCursor(ts: number): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: HELSINKI,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .format(new Date(ts * 1000))
    // en-GB comma-separates the parts; the panel is tight and the reading is
    // just as clear without them.
    .replace(/,/g, '');
}

export function formatAgo(ts: number, edge: number): string {
  const seconds = Math.max(0, edge - ts);
  if (seconds < 90) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 90) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 36) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/** The one thing worth saying about the playback, or nothing: a gap, a load or an error. */
export function replayNote({ error, inGap, loading }: { error: string | null; inGap: boolean; loading: boolean }): string | null {
  if (error) return error;
  if (inGap) return 'Nothing was recorded here — skip or drag on to find history.';
  return loading ? 'Loading history…' : null;
}
