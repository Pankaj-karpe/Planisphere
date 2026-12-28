import { useCallback, useState } from 'react';
import { useLocationStore } from '@/state/locationStore';

interface GeoState {
  status: 'idle' | 'locating' | 'error';
  message: string | null;
}

export function useGeolocation() {
  const setPlace = useLocationStore((s) => s.setPlace);
  const [state, setState] = useState<GeoState>({ status: 'idle', message: null });

  const locate = useCallback(
    (onSuccess?: () => void) => {
      if (!('geolocation' in navigator)) {
        setState({ status: 'error', message: 'This browser has no location support.' });
        return;
      }
      setState({ status: 'locating', message: null });
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const ok = setPlace(pos.coords.latitude, pos.coords.longitude, 'gps', 'My location');
          setState(ok ? { status: 'idle', message: null } : { status: 'error', message: 'Your device returned an invalid position.' });
          if (ok) onSuccess?.();
        },
        (err) => {
          const message =
            err.code === err.PERMISSION_DENIED ? 'Location permission was denied. Enter coordinates instead.'
              : err.code === err.TIMEOUT ? 'Locating took too long. Try again or enter coordinates.'
                : 'Your position is unavailable right now.';
          setState({ status: 'error', message });
        },
        { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
      );
    },
    [setPlace],
  );

  return { ...state, locate };
}