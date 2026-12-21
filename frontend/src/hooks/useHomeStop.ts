import { useEffect, useState } from 'react';
import type { NearbyStop, StopDetailsResponse, StopInfo } from '../types';
import { fetchNearbyStops, fetchStopDetails } from '../lib/api';
import { pollDepartures } from '../lib/departures';
import { useSavedStops } from './useSavedStops';

/** How often the nearest stop is looked up again while the reader is moving. */
const RELOCATE_MS = 60_000;
/** Fetched beyond the two shown, so departures leaving between polls are replaced. */
const FETCHED_DEPARTURES = 6;

/**
 * The last answers, kept while the bar is off screen: it goes away whenever a
 * sheet opens, and coming back should not flash a different stop first.
 */
let lastNearest: NearbyStop | null = null;
let lastResponse: { stopId: string; details: StopDetailsResponse } | null = null;

interface HomeStop {
  stop: StopInfo | null;
  /** Walking distance in metres; only the nearest stop has one. */
  distance?: number;
  details: StopDetailsResponse | null;
  failed: boolean;
  now: number;
}

/**
 * The stop the phone's home bar speaks for: the nearest one if the reader has
 * already let the app know where they are, otherwise their first saved stop.
 *
 * It never asks for the location itself. A permission prompt on opening the
 * app is a question nobody invited, so it waits until the permission stands —
 * granted before, or just now through the map's locate control (`locating`).
 */
export function useHomeStop(locating: boolean): HomeStop {
  const { savedStops } = useSavedStops();
  const [granted, setGranted] = useState(lastNearest !== null);
  const [nearest, setNearest] = useState<NearbyStop | null>(lastNearest);
  const [response, setResponse] = useState(lastResponse);
  const [failedStop, setFailedStop] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let permission: PermissionStatus | null = null;
    let active = true;
    const read = () => setGranted(permission?.state === 'granted');
    navigator.permissions?.query({ name: 'geolocation' })
      .then((status) => {
        if (!active) return;
        permission = status;
        read();
        status.addEventListener('change', read);
      })
      .catch(() => { /* Not queryable here: a saved stop still works. */ });
    return () => {
      active = false;
      permission?.removeEventListener('change', read);
    };
  }, []);

  const mayLocate = granted || locating;
  useEffect(() => {
    if (!mayLocate || !navigator.geolocation) return;
    const controller = new AbortController();
    const locate = () => navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (controller.signal.aborted) return;
        fetchNearbyStops(coords.latitude, coords.longitude, controller.signal)
          .then((data) => {
            if (controller.signal.aborted) return;
            lastNearest = data.stops[0] ?? null;
            setNearest(lastNearest);
          })
          .catch(() => { /* Keep the last answer; the next round tries again. */ });
      },
      () => { /* No fix: the last answer, or a saved stop, stands. */ },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
    locate();
    const timer = setInterval(locate, RELOCATE_MS);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [mayLocate]);

  const near = mayLocate ? nearest : null;
  const stop: StopInfo | null = near ?? savedStops[0] ?? null;
  const stopId = stop?.gtfsId ?? null;

  useEffect(() => {
    if (!stopId) return;
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const stopPolling = pollDepartures(
      (signal) => fetchStopDetails(stopId, FETCHED_DEPARTURES, signal),
      (details) => {
        lastResponse = { stopId, details };
        setResponse(lastResponse);
        setFailedStop(null);
        setNow(Date.now());
      },
      () => setFailedStop(stopId),
    );
    return () => {
      clearInterval(clock);
      stopPolling();
    };
  }, [stopId]);

  return {
    stop,
    distance: near?.distance,
    details: response?.stopId === stopId ? response.details : null,
    failed: failedStop !== null && failedStop === stopId,
    now,
  };
}
