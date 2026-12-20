import {useEffect, useState} from 'react';
import {DEFAULT_CENTER} from '../data/tariffs';
import {Language, TRANSLATIONS} from '../i18n/translations';
import {fetchDistrictSettlements, KOCHKOR_DISTRICT_BOUNDS, MapBounds} from '../lib/osm';
import {LatLngPoint, LocationPoint} from '../types/taxi';

export interface KochkorDistrictData {
  center: LatLngPoint | null;
  viewport: MapBounds | null;
  settlements: LocationPoint[];
  isLoading: boolean;
}

/** Сёла Кочкорского района из OpenStreetMap, ближайшие к точке подачи — первыми. */
export function useKochkorDistrict(
  lang: Language,
  near: LatLngPoint = DEFAULT_CENTER
): KochkorDistrictData {
  const [settlements, setSettlements] = useState<LocationPoint[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const nearKey = `${near.lat.toFixed(2)},${near.lng.toFixed(2)}`;

  useEffect(() => {
    let cancelled = false;
    const [lat, lng] = nearKey.split(',').map(Number);
    setIsLoading(true);
    fetchDistrictSettlements(
      lang,
      {lat, lng},
      TRANSLATIONS[lang].routesErrors.defaultDistrictAddress
    ).then((items) => {
      if (cancelled) return;
      setSettlements(items);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [lang, nearKey]);

  return {
    center: DEFAULT_CENTER,
    viewport: KOCHKOR_DISTRICT_BOUNDS,
    settlements,
    isLoading,
  };
}
