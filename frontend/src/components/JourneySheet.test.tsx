import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { JourneyItinerary, JourneyLeg } from '../types';
import { JourneySheet } from './JourneySheet';

const now = Date.parse('2026-12-21T22:40:00+02:00');
const minute = 60_000;
const leg = (over: Partial<JourneyLeg>): JourneyLeg => ({
  mode: 'WALK', transit: false, duration: 120, distance: 300,
  startTime: now + minute, endTime: now + 3 * minute,
  from: { name: 'Home', lat: 60.17, lon: 24.94 }, to: { name: 'Rautatieasema', lat: 60.17, lon: 24.94 },
  intermediateStops: [], geometry: '', ...over,
});
const tram = (over: Partial<JourneyLeg> = {}) => leg({
  mode: 'TRAM', transit: true, realtime: true, headsign: 'Katajanokka',
  route: { shortName: '4', longName: '', color: '00985f' } as JourneyLeg['route'],
  startTime: now + 3 * minute, endTime: now + 15 * minute, ...over,
});
const route = (legs: JourneyLeg[]): JourneyItinerary => ({
  duration: 840, walkDistance: 300, startTime: now + minute, endTime: now + 15 * minute, transfers: 0, legs,
});
const first = route([leg({}), tram()]);
const second = route([leg({ distance: 1200 })]);

const render = (over: Partial<Parameters<typeof JourneySheet>[0]> = {}) =>
  renderToStaticMarkup(
    <JourneySheet
      picker={null}
      onEdit={() => {}} onPickerShown={() => {}}
      from="your location" to="Katajanokka"
      itineraries={[first, second]} selected={first} isSelected={(it) => it === first} onSelect={() => {}}
      loading={false} error={null} onSearchAgain={() => {}}
      streetModes={[{ mode: 'walk', label: 'Walk' }, { mode: 'bike', label: 'Bike' }]}
      streetMode="walk" onStreetMode={() => {}}
      stale={false} cancelled={false} transfers={[]} alerts={[]} vehicleFor={() => undefined}
      now={now} isCollapsed={false} onToggleCollapse={() => {}} onClose={() => {}}
      {...over}
    />
  );

describe('JourneySheet', () => {
  it('lists each route by its lines, when to leave, arrival and duration', () => {
    const markup = render();
    expect(markup).toContain('To Katajanokka');
    expect(markup).toContain('Leave in 1 min, arrive 22:55');
    expect(markup).toContain('14 min');
    expect(markup).toContain('Walk 1.2 km');
    expect(markup).not.toContain('Search again');
  });

  it('folds to the chosen route alone', () => {
    const markup = render({ isCollapsed: true });
    expect(markup).toContain('Leave in 1 min');
    expect(markup).not.toContain('Walk 1.2 km');
    expect(markup).not.toContain('Bike');
  });

  it('says what is wrong with the chosen route, worst first', () => {
    expect(render({ isCollapsed: true })).not.toContain('journey-row__problem');
    expect(render({ isCollapsed: true, stale: true })).toContain('Not updating');
    const both = render({ isCollapsed: true, stale: true, cancelled: true });
    expect(both).toContain('Cancelled');
    expect(both).not.toContain('Not updating');
  });

  it('offers a new search once a route has gone, or when none came', () => {
    expect(render({ now: now + 5 * minute })).toContain('Search again');
    expect(render({ itineraries: [], selected: null, error: 'No routes found for this trip.' })).toContain('Search again');
  });

  it('shows only the picker while a place is being picked', () => {
    const markup = render({ picker: <p>fields</p> });
    expect(markup).toContain('fields');
    expect(markup).not.toContain('Leave in');
  });
});
