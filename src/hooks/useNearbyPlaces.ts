import {useEffect, useRef, useState} from 'react';
import {useMapsLibrary} from '@vis.gl/react-google-maps';
import {Language, TRANSLATIONS} from '../i18n/translations';
import {LatLngPoint, LocationPoint} from '../types/taxi';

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

export function useNearbyPlaces(
  center: LatLngPoint | null,
  lang: Language = 'ru'
) {
  const placesLib = useMapsLibrary('places');
  const [places, setPlaces] = useState<LocationPoint[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const centerRef = useRef(center);

  useEffect(() => {
    centerRef.current = center;
  });

  const centerKey = center
    ? `${center.lat.toFixed(3)},${center.lng.toFixed(3)}::${lang}`
    : '';

  useEffect(() => {
    const activeCenter = centerRef.current;
    if (!placesLib || !activeCenter || !centerKey) return;
    if (lastFetchedKeyRef.current === centerKey) return;

    let cancelled = false;
    let settled = false;
    lastFetchedKeyRef.current = centerKey;
    setIsLoading(true);
    const nearbyFallback = TRANSLATIONS[lang].routesErrors.nearbyLabel;

    placesLib.Place.searchNearby({
      fields: ['id', 'displayName', 'formattedAddress', 'location'],
      locationRestriction: {
        center: {lat: activeCenter.lat, lng: activeCenter.lng},
        radius: 15000,
      },
      maxResultCount: 6,
      language: lang,
    })
      .then(({places: found}) => {
        settled = true;
        if (cancelled) return;
        setIsLoading(false);
        if (!found) return;
        const mapped: LocationPoint[] = found
          .filter((p) => p.location && p.displayName)
          .map((p, idx) => ({
            id: p.id || `nearby_${idx}`,
            label: p.displayName || nearbyFallback,
            address: p.formattedAddress || p.displayName || '',
            coords: {
              lat: p.location!.lat(),
              lng: p.location!.lng(),
            },
          }));
        setPlaces(mapped);
      })
      .catch((err: unknown) => {
        settled = true;
        if (cancelled) return;
        checkQuotaError(err);
        setIsLoading(false);
        console.error('Nearby places search failed:', err);
      });

    return () => {
      cancelled = true;
      // The result of an interrupted request is dropped, so allow the same
      // key to be fetched again instead of leaving the list empty.
      if (!settled && lastFetchedKeyRef.current === centerKey) {
        lastFetchedKeyRef.current = null;
      }
    };
  }, [placesLib, centerKey, lang]);

  return {places, isLoading};
}
