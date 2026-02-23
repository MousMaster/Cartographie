// ─── GeolocationService ───────────────────────────────────────────────────────
// Wraps the browser Geolocation API (watchPosition / clearWatch).
// Pure class — no React, no Leaflet, no side-effects beyond the Web API.

import type { GpsPosition } from '../types';

export class GeolocationService {
  private watchId: number | null = null;

  /**
   * Start watching the device position.
   * `onPosition` is called for every new fix.
   * `onError` is called if the browser denies permission or the API fails.
   */
  start(
    onPosition: (pos: GpsPosition) => void,
    onError:    (err: string) => void,
  ): void {
    if (!navigator.geolocation) {
      onError('La geolocalisation n\'est pas supportee par ce navigateur.');
      return;
    }

    // Clear any existing watcher first
    this.stop();

    this.watchId = navigator.geolocation.watchPosition(
      (position) => {
        onPosition({
          lat:       position.coords.latitude,
          lng:       position.coords.longitude,
          timestamp: position.timestamp,
        });
      },
      (err) => {
        onError(err.message);
      },
      {
        enableHighAccuracy: true,
        maximumAge:         0,
        timeout:            10_000,
      },
    );
  }

  /** Stop watching and release the watcher handle. */
  stop(): void {
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
  }

  /** Returns true if a watch is currently active. */
  isTracking(): boolean {
    return this.watchId !== null;
  }
}
