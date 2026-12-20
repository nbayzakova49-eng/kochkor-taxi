import {useCallback, useEffect, useState} from 'react';
import {Language, TRANSLATIONS} from '../i18n/translations';
import {fetchRoute, MapBounds} from '../lib/osm';
import {LatLngPoint} from '../types/taxi';

export interface ComputedRouteResult {
  path: LatLngPoint[];
  distanceMeters: number;
  durationMillis: number;
  viewport?: MapBounds;
  /** Сервис маршрутов не ответил: расстояние оценено по прямой. */
  estimated: boolean;
}

function serializePoint(pt: LatLngPoint | null | undefined): string {
  if (!pt) return '';
  return `${pt.lat.toFixed(6)},${pt.lng.toFixed(6)}`;
}

/** Маршрут по дорогам (OSRM, данные OpenStreetMap). Ключ не нужен. */
export function useRouteCalculator(
  origin: LatLngPoint | null,
  destination: LatLngPoint | null,
  lang: Language = 'ru'
) {
  const [route, setRoute] = useState<ComputedRouteResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<'noRoute' | 'failedRoute' | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const originKey = serializePoint(origin);
  const destinationKey = serializePoint(destination);

  useEffect(() => {
    if (!originKey || !destinationKey) {
      setRoute(null);
      setErrorKey(null);
      setIsLoading(false);
      return;
    }
    const [oLat, oLng] = originKey.split(',').map(Number);
    const [dLat, dLng] = destinationKey.split(',').map(Number);
    const controller = new AbortController();
    setErrorKey(null);
    setIsLoading(true);

    fetchRoute({lat: oLat, lng: oLng}, {lat: dLat, lng: dLng}, controller.signal)
      .then((r) => {
        if (controller.signal.aborted) return;
        setRoute({
          path: r.path,
          distanceMeters: r.distanceMeters,
          durationMillis: r.durationMillis,
          viewport: r.bounds,
          estimated: r.estimated,
        });
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        console.error('Error computing route:', err);
        setRoute(null);
        setErrorKey('failedRoute');
        setIsLoading(false);
      });

    return () => controller.abort();
  }, [originKey, destinationKey, retryTick]);

  const retry = useCallback(() => setRetryTick((t) => t + 1), []);

  const error = errorKey ? TRANSLATIONS[lang].routesErrors[errorKey] : null;

  return {route, isLoading, error, retry, isReady: true};
}
