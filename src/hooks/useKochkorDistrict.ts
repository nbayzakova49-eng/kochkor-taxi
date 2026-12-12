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

export interface KochkorDistrictData {
  center: LatLngPoint | null;
  viewport: google.maps.LatLngBounds | null;
  settlements: LocationPoint[];
  isLoading: boolean;
}

const DISTRICT_QUERY: Record<Language, string> = {
  ky: 'Кочкор району, Нарын облусу, Кыргызстан',
  ru: 'Кочкорский район, Нарынская область, Кыргызстан',
  en: 'Kochkor District, Naryn Region, Kyrgyzstan',
};

const SETTLEMENTS_QUERY: Record<Language, string> = {
  ky: 'айыл Кочкор району, Нарын облусу, Кыргызстан',
  ru: 'село Кочкорский район, Нарынская область, Кыргызстан',
  en: 'village Kochkor District, Naryn Region, Kyrgyzstan',
};

export function useKochkorDistrict(lang: Language): KochkorDistrictData {
  const placesLib = useMapsLibrary('places');
  const [center, setCenter] = useState<LatLngPoint | null>(null);
  const [viewport, setViewport] = useState<google.maps.LatLngBounds | null>(
    null
  );
  const [settlements, setSettlements] = useState<LocationPoint[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const fetchedLangRef = useRef<Language | null>(null);

  useEffect(() => {
    if (!placesLib || fetchedLangRef.current === lang) return;
    fetchedLangRef.current = lang;

    let cancelled = false;
    setIsLoading(true);
    const fallbackText = TRANSLATIONS[lang].routesErrors;

    const districtReq = placesLib.Place.searchByText({
      textQuery: DISTRICT_QUERY[lang],
      fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
      language: lang,
      region: 'KG',
      maxResultCount: 1,
    });

    const settlementsReq = placesLib.Place.searchByText({
      textQuery: SETTLEMENTS_QUERY[lang],
      fields: ['id', 'displayName', 'formattedAddress', 'location'],
      language: lang,
      region: 'KG',
      maxResultCount: 8,
    });

    Promise.allSettled([districtReq, settlementsReq])
      .then(([districtRes, settlementsRes]) => {
        if (cancelled) return;
        setIsLoading(false);

        if (districtRes.status === 'fulfilled') {
          const place = districtRes.value.places?.[0];
          if (place?.location) {
            setCenter({
              lat: place.location.lat(),
              lng: place.location.lng(),
            });
          }
          if (place?.viewport) {
            setViewport(place.viewport);
          }
        } else {
          checkQuotaError(districtRes.reason);
        }

        if (settlementsRes.status === 'fulfilled') {
          const found = settlementsRes.value.places ?? [];
          const mapped: LocationPoint[] = found
            .filter((p) => p.location && p.displayName)
            .map((p, idx) => ({
              id: p.id || `kochkor_place_${idx}`,
              label: p.displayName || fallbackText.defaultPlaceLabel,
              address: p.formattedAddress || fallbackText.defaultDistrictAddress,
              coords: {
                lat: p.location!.lat(),
                lng: p.location!.lng(),
              },
            }));
          setSettlements(mapped);
        } else {
          checkQuotaError(settlementsRes.reason);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        checkQuotaError(err);
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, lang]);

  return {center, viewport, settlements, isLoading};
}
