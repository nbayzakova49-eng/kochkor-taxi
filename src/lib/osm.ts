/**
 * Бесплатные картографические сервисы на данных OpenStreetMap — без ключей и
 * без банковской карты:
 *   - плитки карты: tile.openstreetmap.org
 *   - поиск адресов (подсказки): Photon (photon.komoot.io)
 *   - адрес по точке на карте: Nominatim (nominatim.openstreetmap.org)
 *   - маршрут, расстояние и время: OSRM (router.project-osrm.org)
 *   - сёла района: Overpass API (overpass-api.de), кэш в браузере на 7 дней
 *
 * Любой адрес можно заменить своим сервером через переменные VITE_* при сборке.
 * Если сервис маршрутов недоступен, расстояние оценивается по прямой.
 */
import type {Language} from '../i18n/translations';
import type {LatLngPoint, LocationPoint} from '../types/taxi';

const env = import.meta.env;

export const TILE_URL =
  (env.VITE_MAP_TILE_URL as string | undefined) ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION =
  (env.VITE_MAP_TILE_ATTRIBUTION as string | undefined) ||
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const PHOTON_URL = (
  (env.VITE_PHOTON_URL as string | undefined) || 'https://photon.komoot.io'
).replace(/\/+$/, '');
const NOMINATIM_URL = (
  (env.VITE_NOMINATIM_URL as string | undefined) ||
  'https://nominatim.openstreetmap.org'
).replace(/\/+$/, '');
const OSRM_URL = (
  (env.VITE_OSRM_URL as string | undefined) || 'https://router.project-osrm.org'
).replace(/\/+$/, '');
const OVERPASS_URL =
  (env.VITE_OVERPASS_URL as string | undefined) ||
  'https://overpass-api.de/api/interpreter';

export interface MapBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

/** Обжитая часть Кочкорского района (долина), для кнопки «Весь район». */
export const KOCHKOR_DISTRICT_BOUNDS: MapBounds = {
  south: 41.9,
  west: 75.3,
  north: 42.4,
  east: 76.2,
};

/** Кыргызстан: поиск адресов ограничен страной. */
const KG_BBOX = '69.2,39.1,80.3,43.3';

export function boundsOf(points: LatLngPoint[]): MapBounds | undefined {
  if (points.length === 0) return undefined;
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  for (const p of points) {
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
    west = Math.min(west, p.lng);
    east = Math.max(east, p.lng);
  }
  return {south, west, north, east};
}

function haversine(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Запрос с ограничением по времени: медленный мобильный интернет не «вешает» сайт. */
async function getJson<T>(url: string, signal?: AbortSignal, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {Accept: 'application/json'},
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

// ---------------------------------------------------------------------------
// Маршрут
// ---------------------------------------------------------------------------

export interface RouteResult {
  path: LatLngPoint[];
  distanceMeters: number;
  durationMillis: number;
  bounds?: MapBounds;
  /** true — сервис маршрутов не ответил, расстояние оценено по прямой. */
  estimated: boolean;
}

/** Оценка без сервиса: дорога ≈ 1,35 × прямая, средняя скорость 35 км/ч. */
export function estimateRoute(a: LatLngPoint, b: LatLngPoint): RouteResult {
  const distanceMeters = Math.round(haversine(a, b) * 1.35);
  return {
    path: [a, b],
    distanceMeters,
    durationMillis: Math.round((distanceMeters / (35000 / 3600)) * 1000),
    bounds: boundsOf([a, b]),
    estimated: true,
  };
}

export async function fetchRoute(
  a: LatLngPoint,
  b: LatLngPoint,
  signal?: AbortSignal
): Promise<RouteResult> {
  const coords = `${a.lng},${a.lat};${b.lng},${b.lat}`;
  try {
    const data = await getJson<{
      code: string;
      routes?: {
        distance: number;
        duration: number;
        geometry: {coordinates: [number, number][]};
      }[];
    }>(
      `${OSRM_URL}/route/v1/driving/${coords}?overview=full&geometries=geojson`,
      signal
    );
    const r = data.routes?.[0];
    if (data.code !== 'Ok' || !r) return estimateRoute(a, b);
    const path = r.geometry.coordinates.map(([lng, lat]) => ({lat, lng}));
    return {
      path: path.length >= 2 ? path : [a, b],
      distanceMeters: Math.round(r.distance),
      durationMillis: Math.round(r.duration * 1000),
      bounds: boundsOf(path.length >= 2 ? path : [a, b]),
      estimated: false,
    };
  } catch (err) {
    if (signal?.aborted) throw err;
    return estimateRoute(a, b);
  }
}

// ---------------------------------------------------------------------------
// Поиск адресов (Photon)
// ---------------------------------------------------------------------------

interface PhotonFeature {
  geometry: {coordinates: [number, number]};
  properties: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    district?: string;
    county?: string;
    state?: string;
    country?: string;
  };
}

export interface AddressSuggestion {
  point: LocationPoint;
  main: string;
  secondary: string;
}

export async function searchAddresses(
  query: string,
  bias: LatLngPoint,
  lang: Language,
  signal?: AbortSignal
): Promise<AddressSuggestion[]> {
  const params = new URLSearchParams({
    q: query,
    lat: String(bias.lat),
    lon: String(bias.lng),
    limit: '8',
    bbox: KG_BBOX,
  });
  // Photon понимает только default/en/de/fr; default — местные названия.
  if (lang === 'en') params.set('lang', 'en');
  const data = await getJson<{features?: PhotonFeature[]}>(
    `${PHOTON_URL}/api/?${params}`,
    signal
  );
  const seen = new Set<string>();
  const out: AddressSuggestion[] = [];
  for (const f of data.features ?? []) {
    const p = f.properties;
    const [lng, lat] = f.geometry.coordinates;
    const streetLine = [p.street, p.housenumber].filter(Boolean).join(' ');
    const main = p.name || streetLine || p.city || p.county;
    if (!main) continue;
    const secondary = [
      p.name && streetLine ? streetLine : '',
      p.city && p.city !== main ? p.city : '',
      p.county && p.county !== main ? p.county : '',
      p.state,
    ]
      .filter(Boolean)
      .join(', ');
    const key = `${main}|${secondary}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      main,
      secondary,
      point: {
        id: `osm_${p.osm_type ?? ''}${p.osm_id ?? out.length}`,
        label: main,
        address: secondary || main,
        coords: {lat, lng},
      },
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Адрес по точке (Nominatim)
// ---------------------------------------------------------------------------

export async function reverseGeocode(
  coords: LatLngPoint,
  lang: Language
): Promise<{label: string; address: string} | null> {
  const params = new URLSearchParams({
    format: 'jsonv2',
    lat: String(coords.lat),
    lon: String(coords.lng),
    zoom: '18',
    'accept-language': lang === 'ky' ? 'ky,ru' : lang,
  });
  try {
    const data = await getJson<{
      name?: string;
      display_name?: string;
      address?: Record<string, string>;
    }>(`${NOMINATIM_URL}/reverse?${params}`);
    if (!data.display_name) return null;
    const a = data.address ?? {};
    const street = [a.road, a.house_number].filter(Boolean).join(' ');
    const place = a.village || a.town || a.city || a.hamlet || a.county || '';
    const label =
      data.name ||
      [street, place].filter(Boolean).join(', ') ||
      data.display_name.split(',').slice(0, 2).join(',').trim();
    return {label, address: data.display_name};
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Сёла Кочкорского района (Overpass), кэш на 7 дней
// ---------------------------------------------------------------------------

const SETTLEMENTS_CACHE_KEY = 'vput_kg_settlements_v1';
const SETTLEMENTS_TTL_MS = 7 * 24 * 3600 * 1000;

interface RawSettlement {
  id: number;
  lat: number;
  lng: number;
  names: Record<string, string>;
}

let settlementsPromise: Promise<RawSettlement[]> | null = null;

function loadRawSettlements(): Promise<RawSettlement[]> {
  if (settlementsPromise) return settlementsPromise;
  try {
    const cached = JSON.parse(localStorage.getItem(SETTLEMENTS_CACHE_KEY) || 'null');
    if (cached && Date.now() - cached.at < SETTLEMENTS_TTL_MS && cached.items?.length) {
      settlementsPromise = Promise.resolve(cached.items as RawSettlement[]);
      return settlementsPromise;
    }
  } catch {
    // ignore
  }
  const b = KOCHKOR_DISTRICT_BOUNDS;
  const query =
    `[out:json][timeout:25];node["place"~"^(village|town|hamlet)$"]` +
    `(${b.south},${b.west},${b.north},${b.east});out 80;`;
  settlementsPromise = fetch(OVERPASS_URL, {
    method: 'POST',
    body: new URLSearchParams({data: query}),
  })
    .then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then((data: {elements?: {id: number; lat: number; lon: number; tags?: Record<string, string>}[]}) => {
      const items: RawSettlement[] = (data.elements ?? [])
        .filter((e) => e.tags?.name)
        .map((e) => ({
          id: e.id,
          lat: e.lat,
          lng: e.lon,
          names: {
            default: e.tags!.name,
            ru: e.tags!['name:ru'] || '',
            ky: e.tags!['name:ky'] || '',
            en: e.tags!['name:en'] || '',
          },
        }));
      try {
        localStorage.setItem(SETTLEMENTS_CACHE_KEY, JSON.stringify({at: Date.now(), items}));
      } catch {
        // ignore
      }
      return items;
    })
    .catch(() => {
      settlementsPromise = null; // попробовать снова при следующем открытии
      return [];
    });
  return settlementsPromise;
}

export async function fetchDistrictSettlements(
  lang: Language,
  near: LatLngPoint,
  districtAddress: string
): Promise<LocationPoint[]> {
  const raw = await loadRawSettlements();
  return raw
    .map((s) => ({
      s,
      d: haversine(near, {lat: s.lat, lng: s.lng}),
    }))
    .sort((x, y) => x.d - y.d)
    .map(({s}) => ({
      id: `osm_node${s.id}`,
      label: s.names[lang] || s.names.default,
      address: districtAddress,
      coords: {lat: s.lat, lng: s.lng},
    }));
}
