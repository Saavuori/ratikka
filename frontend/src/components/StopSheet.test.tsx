import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Alert, StopDepartureInfo } from '../types';
import { StopSheet, type StopSheetProps } from './StopSheet';

const NOW = Date.parse('2026-12-21T12:00:00+02:00');

const departure = (minutes: number, over: Partial<StopDepartureInfo> = {}) => ({
  line: '4',
  headsign: 'Katajanokka',
  realtime: true,
  tripId: `HSL:${minutes}`,
  scheduledDepartureTime: NOW + minutes * 60_000,
  realtimeDepartureTime: NOW + minutes * 60_000,
  departureDelay: 0,
  ...over,
} as StopDepartureInfo);

const alert = (headerText: string) => ({ headerText, descriptionText: 'Until Friday', severityLevel: 'WARNING' } as Alert);

const render = (over: Partial<StopSheetProps> = {}) => renderToStaticMarkup(
  <StopSheet
    name="Rautatieasema" subtitle="180 m · Platform 2" departures={[departure(3)]} now={NOW}
    stale={false} failed={false} alerts={[]} saved={false} savedFull={false} onToggleSaved={vi.fn()}
    onSelectDeparture={vi.fn()} followingLine={undefined} onStopFollowing={vi.fn()} peek={null}
    onExpand={vi.fn()} isCollapsed={false} onToggleCollapse={vi.fn()} onClose={vi.fn()} {...over}
  />,
);

describe('StopSheet', () => {
  it('says nothing about a departure that is running to time', () => {
    const html = render();
    expect(html).toContain('3 min');
    expect(html).not.toMatch(/late|On time|Live|Scheduled|12:03/);
  });

  it('marks late, cancelled and timetable-only departures', () => {
    expect(render({ departures: [departure(3, { departureDelay: 190 })] })).toContain('3 min late');
    expect(render({ departures: [departure(3, { realtime: false })] })).toContain('Scheduled');
    const cancelled = render({ departures: [departure(3, { realtimeState: 'CANCELED' })] });
    expect(cancelled).toContain('Cancelled');
    expect(cancelled).toContain('12:03');
  });

  it('drops departures that have gone and says so when none are left', () => {
    expect(render({ departures: [departure(-2)] })).toContain('No upcoming departures');
  });

  it('gives alerts one line, with a count for the rest', () => {
    const html = render({ alerts: [alert('Detour'), alert('Lift broken')] });
    expect(html).toContain('Detour');
    expect(html).toContain('+1');
    expect(html).not.toMatch(/Lift broken|Until Friday/);
  });

  it('tells old times apart from live ones', () => {
    const html = render({ stale: true, departures: [departure(3, { departureDelay: 190 })] });
    expect(html).toContain('Not updating');
    expect(html).not.toContain('late');
    expect(render({ departures: undefined, failed: true })).toContain('Could not load departures');
  });

  it('folds to one arrival, keeping the alert count and the way back', () => {
    const html = render({ peek: <b>card</b>, alerts: [alert('Detour')] });
    expect(html).toContain('card');
    expect(html).toContain('All departures');
    expect(html).toContain('1 alert');
    expect(html).not.toContain('Katajanokka');
  });
});
