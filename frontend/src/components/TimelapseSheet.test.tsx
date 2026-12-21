import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { VehiclePosition } from '../types';
import { TimelapseSheet } from './TimelapseSheet';

const from = Date.parse('2026-09-06T00:00:00+03:00') / 1000;
const range = { from, to: from + 86_400 };
const vehicle = { veh: '40-1', desi: '4', dl: 120 } as VehiclePosition;

const render = (over: Partial<Parameters<typeof TimelapseSheet>[0]> = {}) =>
  renderToStaticMarkup(
    <TimelapseSheet
      cursor={from + 43_200} range={range} playing={false} speed={8} loading={false} inGap={false} error={null}
      days={null} retentionDays={7}
      onSeek={() => {}} onToggle={() => {}} onSpeed={() => {}} onExit={() => {}}
      vehicle={null} isFollowing={false} onToggleFollow={() => {}} onCloseVehicle={() => {}}
      {...over}
    />
  );

describe('TimelapseSheet', () => {
  it('keeps to the moment, play, ten minutes either way and the way out', () => {
    const markup = render();
    expect(markup).toContain('12:00:00');
    expect(markup).toContain('aria-label="Play"');
    expect(markup).toContain('Back ten minutes');
    expect(markup).toContain('Forward ten minutes');
    expect(markup).toContain('Back to live');
    expect(markup).not.toContain('Back one day');
    expect(markup).not.toContain('240×');
  });

  it('says when nothing was recorded', () => {
    expect(render({ inGap: true })).toContain('Nothing was recorded here');
  });

  it('names the vehicle picked out of the replay', () => {
    const markup = render({ vehicle, headsign: 'Katajanokka' });
    expect(markup).toContain('Katajanokka');
    expect(markup).toContain('2 min late');
    expect(render({ vehicle })).toContain('Line 4');
  });
});
