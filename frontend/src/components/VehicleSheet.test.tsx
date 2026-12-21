import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Alert, TripDetailsResponse, VehiclePosition } from '../types';
import { VehicleSheet, type VehicleSheetProps } from './VehicleSheet';

const vehicle = {
  veh: '40-400', desi: '4', lat: 60.17, lng: 24.94, hdg: 90, spd: 6, dl: 75, drst: 0,
  route: 'HSL:1004', stop: null, nextStop: 'HSL:2', ts: 0, tripId: 'HSL:t', mode: 'tram',
} as VehiclePosition;

const tripDetails = {
  tripId: 'HSL:t',
  headsign: 'Katajanokka',
  route: {},
  stops: ['Kauppatori', 'Senaatintori', 'Ritarihuone'].map((name, i) => ({
    gtfsId: `HSL:${i + 1}`, name, realtimeArrival: `12:0${i * 2}`,
  })),
} as unknown as TripDetailsResponse;

const alert = {
  headerText: 'Detour', descriptionText: 'Until Friday', severityLevel: 'WARNING',
  entities: [{ type: 'Route', shortName: '4' }],
} as Alert;

const render = (over: Partial<VehicleSheetProps> = {}) => renderToStaticMarkup(
  <VehicleSheet
    vehicle={vehicle} live vehicles={{}} tripDetails={tripDetails} failed={false} alerts={[]}
    now={Date.parse('2026-12-21T12:00:00+02:00')} isFollowing={false} onToggleFollow={vi.fn()} isCollapsed
    onToggleCollapse={vi.fn()} onSelectVehicle={vi.fn()} onClose={vi.fn()} {...over}
  />,
);

describe('VehicleSheet', () => {
  it('folds to destination, delay, next stop and Follow', () => {
    const html = render();
    expect(html).toContain('Katajanokka');
    expect(html).toContain('1 min late');
    expect(html).toContain('Next: Senaatintori');
    expect(html).toContain('2 min');
    expect(html).toContain('>Follow<');
    expect(html).not.toMatch(/Ritarihuone|km\/h/);
  });

  it('names the stop it is standing at', () => {
    expect(render({ vehicle: { ...vehicle, stop: 'HSL:2', drst: 1 } })).toContain('At Senaatintori');
  });

  it('pulls up to the stops still to come', () => {
    const html = render({ isCollapsed: false, alerts: [alert] });
    expect(html).toContain('Ritarihuone');
    expect(html).not.toContain('Kauppatori');
    expect(html).toContain('Show earlier stops');
    expect(html).toContain('Detour');
    expect(html).not.toMatch(/Until Friday|km\/h/);
  });

  it('offers no camera or telemetry for a trip whose vehicle is not running yet', () => {
    expect(render({ live: false })).toContain('Not on the map yet');
    expect(render({ live: false })).not.toContain('Follow');
    expect(render({ live: false, isCollapsed: false })).not.toContain('diagnostics');
  });

  it('says when the stops could not be loaded', () => {
    expect(render({ tripDetails: null, failed: true, isCollapsed: false })).toContain('Could not load the stops');
  });
});
