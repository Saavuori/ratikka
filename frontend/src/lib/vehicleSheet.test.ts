import { describe, expect, it } from 'vitest';
import { pullDirection } from '../hooks/useSheetSwipe';
import { delayText, stopWait } from './vehicleSheet';

describe('delayText', () => {
  it('calls anything under a minute on time', () => {
    expect(delayText(59)).toBe('On time');
    expect(delayText(-59)).toBe('On time');
    expect(delayText(75)).toBe('1 min late');
    expect(delayText(-130)).toBe('2 min early');
  });
});

describe('stopWait', () => {
  const at = (time: string) => new Date(`2026-12-21T${time}:00+02:00`);

  it('counts minutes on the Helsinki clock', () => {
    expect(stopWait('12:07', at('12:00'))).toBe('7 min');
    expect(stopWait('12:07:30', at('12:00'))).toBe('7 min');
  });

  it('says now once the time has come or gone', () => {
    expect(stopWait('12:00', at('12:00'))).toBe('now');
    expect(stopWait('11:58', at('12:00'))).toBe('now');
  });

  it('crosses midnight whichever way the feed writes it', () => {
    expect(stopWait('00:05', at('23:55'))).toBe('10 min');
    expect(stopWait('24:05', at('23:55'))).toBe('10 min');
    expect(stopWait('24:05', at('00:01'))).toBe('4 min');
    expect(stopWait('23:59', at('00:01'))).toBe('now');
  });

  it('gives the clock beyond an hour, and nothing for no time', () => {
    expect(stopWait('13:30', at('12:00'))).toBe('13:30');
    expect(stopWait('25:30', at('23:55'))).toBe('01:30');
    expect(stopWait(undefined, at('12:00'))).toBe('');
  });
});

describe('pullDirection', () => {
  it('tells a pull from a tap and from a sideways swipe', () => {
    expect(pullDirection(5, -80)).toBe('up');
    expect(pullDirection(5, 80)).toBe('down');
    expect(pullDirection(0, 10)).toBeNull();
    expect(pullDirection(90, 60)).toBeNull();
  });
});
