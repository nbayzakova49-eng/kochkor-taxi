import {useCallback, useEffect, useRef, useState} from 'react';
import {useMapsLibrary} from '@vis.gl/react-google-maps';
import {Language, TRANSLATIONS} from '../i18n/translations';
import {LatLngPoint} from '../types/taxi';

export interface ComputedRouteResult {
  path: LatLngPoint[];
  distanceMeters: number;
  durationMillis: number;
  viewport?: google.maps.LatLngBounds;
  nativeRoute: google.maps.routes.Route;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

function checkQuotaError(err: unknown): void {
  const msg = String(err instanceof Error ? err.message : err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('Quota')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function serializePoint(pt: LatLngPoint | null | undefined): string {
  if (!pt) return '';
  return `${pt.lat.toFixed(6)},${pt.lng.toFixed(6)}`;
}

export function useRouteCalculator(
  origin: LatLngPoint | null,
  destination: LatLngPoint | null,
  lang: Language = 'ru'
) {
  const routesLib = useMapsLibrary('routes');
  const [route, setRoute] = useState<ComputedRouteResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<'noRoute' | 'failedRoute' | null>(
    null
  );
  const [retryTick, setRetryTick] = useState(0);

  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  const originKey = serializePoint(origin);
  const destinationKey = serializePoint(destination);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
  });

  useEffect(() => {
    if (!originKey || !destinationKey) {
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      setRoute(null);
      setErrorKey(null);
      setIsLoading(false);
      return;
    }

    if (!routesLib) return;

    const requestKey = `${originKey}->${destinationKey}::${retryTick}`;
    if (lastFetchedKeyRef.current === requestKey) {
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      lastFetchedKeyRef.current = null;
      const orig = originRef.current;
      const dest = destinationRef.current;
      if (!orig || !dest) return;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: {lat: orig.lat, lng: orig.lng},
        destination: {lat: dest.lat, lng: dest.lng},
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = {key: requestKey, promise: activePromise};
    }

    setErrorKey(null);
    setIsLoading(true);

    activePromise
      .then(({routes}) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        setIsLoading(false);

        if (!routes || routes.length === 0) {
          setRoute(null);
          setErrorKey('noRoute');
          return;
        }

        const primaryRoute = routes[0];
        const rawPath = primaryRoute.path ?? [];
        const path: LatLngPoint[] = rawPath.map((pt) => {
          const latVal =
            typeof (pt as unknown as {lat: unknown}).lat === 'function'
              ? ((pt as unknown as {lat: () => number}).lat())
              : Number(pt.lat);
          const lngVal =
            typeof (pt as unknown as {lng: unknown}).lng === 'function'
              ? ((pt as unknown as {lng: () => number}).lng())
              : Number(pt.lng);
          return {lat: latVal, lng: lngVal};
        });

        // Fallback to direct 2-point path if SDK returns empty path
        if (path.length === 0 && originRef.current && destinationRef.current) {
          path.push(originRef.current, destinationRef.current);
        }

        setRoute({
          path,
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          viewport: primaryRoute.viewport ?? undefined,
          nativeRoute: primaryRoute,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        checkQuotaError(err);
        setIsLoading(false);
        setRoute(null);
        console.error('Error computing routes:', err);
        setErrorKey('failedRoute');
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, originKey, destinationKey, retryTick]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setRetryTick((t) => t + 1);
  }, []);

  const error = errorKey ? TRANSLATIONS[lang].routesErrors[errorKey] : null;

  return {
    route,
    isLoading,
    error,
    retry,
    isReady: Boolean(routesLib),
  };
}
