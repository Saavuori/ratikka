import { helsinkiMinutes } from './nextStop';

/** Behind or ahead by less than this is running to time. */
const ON_TIME_SECONDS = 60;

/** A delay in words. `seconds` is positive late. */
export function delayText(seconds: number): string {
  if (Math.abs(seconds) < ON_TIME_SECONDS) return 'On time';
  return `${Math.round(Math.abs(seconds) / 60)} min ${seconds < 0 ? 'early' : 'late'}`;
}

/**
 * How long until a stop time on the network's clock, as the sheet shows it:
 * minutes for the next hour, the clock beyond that. Stop times may be written
 * past 24:00 on a trip that crosses midnight.
 */
export function stopWait(time: string | undefined, now: Date): string {
  const [h, m] = (time ?? '').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '';
  const day = 24 * 60;
  const minutes = (((h * 60 + m - helsinkiMinutes(now)) % day) + day * 1.5) % day - day / 2;
  if (minutes <= 0) return 'now';
  if (minutes <= 60) return `${minutes} min`;
  return `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
