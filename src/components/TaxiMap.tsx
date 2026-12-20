import React, {useEffect, useRef, useState} from 'react';
import type L from 'leaflet';
import {
  fitMapBounds,
  HtmlMarker,
  LeafletMap,
  MapPolyline,
  useLeafletMap,
} from './LeafletMap';
import {boundsOf, KOCHKOR_DISTRICT_BOUNDS, MapBounds, reverseGeocode} from '../lib/osm';
import {Compass, Crosshair, LocateFixed, MapPin, Maximize2} from 'lucide-react';
import {DEFAULT_CENTER} from '../data/tariffs';
import {
  formatDistance,
  formatDuration,
  Language,
  TRANSLATIONS,
} from '../i18n/translations';
import {
  DriverInfo,
  LatLngPoint,
  LocationPoint,
  RidePhase,
} from '../types/taxi';

export interface NearbyCar {
  id: string;
  position: LatLngPoint;
  heading: number;
}

interface TaxiMapProps {
  pickup: LocationPoint | null;
  destination: LocationPoint | null;
  routePath: LatLngPoint[];
  routeViewport?: MapBounds;
  routeDistanceMeters?: number;
  routeDurationMillis?: number;
  districtViewport?: MapBounds | null;
  quickDestinations?: LocationPoint[];
  approachPath: LatLngPoint[];
  ridePhase: RidePhase;
  driverPosition: LatLngPoint | null;
  driverHeading: number;
  driverInfo: DriverInfo | null;
  nearbyCars: NearbyCar[];
  pickingMode: 'pickup' | 'destination' | null;
  followDriver: boolean;
  onToggleFollowDriver: () => void;
  onRequestPickMode?: (mode: 'pickup' | 'destination' | null) => void;
  onSelectQuickDestination?: (point: LocationPoint) => void;
  /**
   * Точка, выбранная на карте. Вызывается сразу (подпись — координаты), а
   * второй раз с refine=true, когда пришёл адрес; тот же id.
   */
  onMapPickLocation: (
    point: LocationPoint,
    mode: 'pickup' | 'destination',
    refine?: boolean
  ) => void;
  onLocateMe: () => void;
  isLocating: boolean;
  lang: Language;
}

const CarSvgIcon: React.FC<{heading: number; isPrimary?: boolean}> = ({
  heading,
  isPrimary = false,
}) => (
  <div
    style={{
      transform: `rotate(${heading}deg)`,
      transition: 'transform 120ms linear',
    }}
    className="relative flex items-center justify-center"
  >
    <svg
      width={isPrimary ? 44 : 34}
      height={isPrimary ? 44 : 34}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="drop-shadow-md"
    >
      <ellipse cx="24" cy="25" rx="11" ry="18" fill="rgba(0,0,0,0.18)" />
      <rect
        x="14"
        y="7"
        width="20"
        height="34"
        rx="7"
        fill={isPrimary ? '#FCE000' : '#FFFFFF'}
        stroke="#19191C"
        strokeWidth="2"
      />
      <path
        d="M16.5 16.5C16.5 14.5 18 13.5 24 13.5C30 13.5 31.5 14.5 31.5 16.5L30.5 21.5H17.5L16.5 16.5Z"
        fill="#19191C"
      />
      <path
        d="M17.5 30.5H30.5L29.8 34.5C29.5 35.8 28 36.5 24 36.5C20 36.5 18.5 35.8 18.2 34.5L17.5 30.5Z"
        fill="#19191C"
      />
      <rect
        x="20"
        y="23"
        width="8"
        height="4.5"
        rx="1.2"
        fill={isPrimary ? '#19191C' : '#FCE000'}
      />
      <circle cx="17.5" cy="8.8" r="1.4" fill="#FFFBEB" />
      <circle cx="30.5" cy="8.8" r="1.4" fill="#FFFBEB" />
    </svg>
  </div>
);

const EndpointAddressMarker: React.FC<{
  point: LocationPoint;
  role: 'pickup' | 'destination';
  letter: string;
  roleLabel: string;
  onChangeOnMap?: () => void;
  changeLabel: string;
}> = ({point, role, letter, roleLabel, onChangeOnMap, changeLabel}) => {
  const [infoOpen, setInfoOpen] = useState(false);

  const isPickup = role === 'pickup';
  const showSubAddress =
    Boolean(point.address) &&
    point.address.trim().toLowerCase() !== point.label.trim().toLowerCase();

  return (
    <>
      <HtmlMarker
        position={point.coords}
        zIndex={isPickup ? 25 : 26}
        onClick={() => setInfoOpen((prev) => !prev)}
      >
        <div className="flex flex-col items-center cursor-pointer select-none">
          {infoOpen && (
            <div
              className="mb-1.5 w-[230px] rounded-xl border border-black/15 bg-white p-2.5 text-[#19191C] shadow-xl space-y-1.5 cursor-default"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#76767A]">
                  {letter} · {roleLabel}
                </div>
                <button
                  type="button"
                  aria-label="×"
                  onClick={() => setInfoOpen(false)}
                  className="-mt-1 -mr-1 h-6 w-6 rounded-md text-[#76767A] hover:bg-black/5"
                >
                  ×
                </button>
              </div>
              <div className="text-sm font-bold leading-snug whitespace-normal">{point.label}</div>
              {point.address && (
                <div className="text-xs text-[#52525B] leading-snug whitespace-normal">
                  {point.address}
                </div>
              )}
              {onChangeOnMap && (
                <button
                  type="button"
                  onClick={() => {
                    setInfoOpen(false);
                    onChangeOnMap();
                  }}
                  className="mt-1 inline-flex items-center rounded-lg bg-[#FCE000] px-2.5 py-1 text-xs font-bold text-[#19191C] hover:bg-[#F2D600]"
                >
                  {changeLabel}
                </button>
              )}
            </div>
          )}
          {/* Address callout card */}
          <div
            className={`mb-1.5 max-w-[230px] rounded-xl px-2.5 py-1.5 shadow-lg border ${
              isPickup
                ? 'bg-[#19191C] text-white border-white/15'
                : 'bg-white text-[#19191C] border-black/15'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded px-1 text-[10px] font-extrabold ${
                  isPickup
                    ? 'bg-[#FCE000] text-[#19191C]'
                    : 'bg-[#19191C] text-white'
                }`}
              >
                {letter}
              </span>
              <span
                className={`text-[10px] font-bold uppercase tracking-wide ${
                  isPickup ? 'text-[#FCE000]' : 'text-[#76767A]'
                }`}
              >
                {roleLabel}
              </span>
            </div>
            <div className="mt-0.5 text-xs font-bold leading-snug line-clamp-1">
              {point.label}
            </div>
            {showSubAddress && (
              <div
                className={`text-[10px] leading-tight line-clamp-1 ${
                  isPickup ? 'text-white/75' : 'text-[#52525B]'
                }`}
              >
                {point.address}
              </div>
            )}
          </div>

          {/* Pin head */}
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full border-[3px] text-xs font-extrabold shadow-lg ${
              isPickup
                ? 'border-[#19191C] bg-[#FCE000] text-[#19191C]'
                : 'border-white bg-[#19191C] text-white'
            }`}
          >
            {letter}
          </div>
          {/* Pin pointer stem */}
          <div
            className={`h-2 w-0.5 ${isPickup ? 'bg-[#19191C]' : 'bg-[#19191C]'}`}
          />
        </div>
      </HtmlMarker>
    </>
  );
};

const MapEffectsController: React.FC<{
  pickup: LocationPoint | null;
  destination: LocationPoint | null;
  routePath: LatLngPoint[];
  routeViewport?: MapBounds;
  approachPath: LatLngPoint[];
  ridePhase: RidePhase;
  driverPosition: LatLngPoint | null;
  followDriver: boolean;
}> = ({
  pickup,
  destination,
  routePath,
  routeViewport,
  approachPath,
  ridePhase,
  driverPosition,
  followDriver,
}) => {
  const map = useLeafletMap();
  const lastFittedKeyRef = useRef<string>('');

  // Fit bounds when route changes or phase switches
  useEffect(() => {
    if (!map) return;

    const pickupKey = pickup
      ? `${pickup.coords.lat.toFixed(4)},${pickup.coords.lng.toFixed(4)}`
      : '';
    const destKey = destination
      ? `${destination.coords.lat.toFixed(4)},${destination.coords.lng.toFixed(4)}`
      : '';
    const fitKey = `${pickupKey}->${destKey}::${ridePhase === 'approaching' ? 'app' : 'main'}`;

    if (lastFittedKeyRef.current === fitKey) return;

    if (ridePhase === 'approaching' && driverPosition && pickup) {
      const bounds = boundsOf([driverPosition, pickup.coords]);
      if (bounds) fitMapBounds(map, bounds, {top: 96, right: 64, bottom: 56, left: 64});
      lastFittedKeyRef.current = fitKey;
      return;
    }

    if (routeViewport) {
      fitMapBounds(map, routeViewport, {top: 108, right: 64, bottom: 56, left: 64});
      lastFittedKeyRef.current = fitKey;
      return;
    }

    if (pickup && destination) {
      const bounds = boundsOf([pickup.coords, destination.coords]);
      if (bounds) fitMapBounds(map, bounds, {top: 108, right: 64, bottom: 56, left: 64});
      lastFittedKeyRef.current = fitKey;
    } else if (pickup) {
      if (lastFittedKeyRef.current !== '') {
        map.setView(pickup.coords, 14);
      } else {
        map.panTo(pickup.coords);
      }
      lastFittedKeyRef.current = fitKey;
    }
  }, [map, pickup, destination, routeViewport, ridePhase, driverPosition]);

  // Smooth camera follow while car is moving
  useEffect(() => {
    if (!map || !followDriver || !driverPosition) return;
    if (ridePhase === 'approaching' || ridePhase === 'in_progress') {
      map.panTo(driverPosition);
    }
  }, [map, followDriver, driverPosition, ridePhase]);

  const showApproach =
    (ridePhase === 'approaching' || ridePhase === 'searching') &&
    approachPath.length >= 2;

  return (
    <>
      {routePath.length >= 2 && (
        <>
          <MapPolyline path={routePath} color="#19191C" weight={8} opacity={0.9} />
          <MapPolyline path={routePath} color="#FCE000" weight={5} />
        </>
      )}
      {showApproach && (
        <MapPolyline path={approachPath} color="#2563EB" weight={5} opacity={0.85} />
      )}
    </>
  );
};

export const TaxiMap: React.FC<TaxiMapProps> = ({
  pickup,
  destination,
  routePath,
  routeViewport,
  routeDistanceMeters = 0,
  routeDurationMillis = 0,
  districtViewport,
  quickDestinations = [],
  approachPath,
  ridePhase,
  driverPosition,
  driverHeading,
  driverInfo,
  nearbyCars,
  pickingMode,
  followDriver,
  onToggleFollowDriver,
  onRequestPickMode,
  onSelectQuickDestination,
  onMapPickLocation,
  onLocateMe,
  isLocating,
  lang,
}) => {
  const mapRef = useRef<L.Map | null>(null);
  const t = TRANSLATIONS[lang].map;

  const handleMapClick = async (coords: LatLngPoint) => {
    // Без кнопки «Карта» нажатие на карту при оформлении задаёт точку Б.
    const mode = pickingMode ?? (ridePhase === 'planning' ? 'destination' : null);
    if (!mode) return;
    const id = `picked_${Date.now()}`;
    // Точка ставится сразу, адрес подписывается, когда ответит сервис.
    onMapPickLocation(
      {
        id,
        label: `${t.pickedPointPrefix} (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
        address: t.pickedOnMapAddress,
        coords,
      },
      mode
    );
    const found = await reverseGeocode(coords, lang);
    if (found) {
      onMapPickLocation({id, label: found.label, address: found.address, coords}, mode, true);
    }
  };

  const handleFitRoute = () => {
    const map = mapRef.current;
    if (!map) return;
    const pad = {top: 108, right: 64, bottom: 56, left: 64};
    if (routeViewport) {
      fitMapBounds(map, routeViewport, pad);
      return;
    }
    if (pickup && destination) {
      const pts = [pickup.coords, destination.coords];
      if (driverPosition) pts.push(driverPosition);
      const bounds = boundsOf(pts);
      if (bounds) fitMapBounds(map, bounds, pad);
    } else if (pickup) {
      map.setView(pickup.coords, 14);
    }
  };

  const handleFitDistrict = () => {
    const map = mapRef.current;
    if (!map) return;
    fitMapBounds(map, districtViewport || KOCHKOR_DISTRICT_BOUNDS, {
      top: 96,
      right: 56,
      bottom: 48,
      left: 56,
    });
  };

  const panToPoint = (coords: LatLngPoint) => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(coords, Math.max(map.getZoom() ?? 12, 14));
  };

  // Filter landmark pins that are not duplicating active pickup or destination
  const visibleDistrictPins =
    ridePhase === 'planning'
      ? quickDestinations.filter((item) => {
          const sameAsPickup =
            pickup &&
            Math.abs(item.coords.lat - pickup.coords.lat) < 0.001 &&
            Math.abs(item.coords.lng - pickup.coords.lng) < 0.001;
          const sameAsDest =
            destination &&
            Math.abs(item.coords.lat - destination.coords.lat) < 0.001 &&
            Math.abs(item.coords.lng - destination.coords.lng) < 0.001;
          return !sameAsPickup && !sameAsDest;
        })
      : [];

  return (
    <div className="relative h-full w-full">
      <LeafletMap
        center={DEFAULT_CENTER}
        zoom={13}
        mapRef={mapRef}
        crosshair={Boolean(pickingMode)}
        onClick={(p) => void handleMapClick(p)}
      >
        <MapEffectsController
          pickup={pickup}
          destination={destination}
          routePath={routePath}
          routeViewport={routeViewport}
          approachPath={approachPath}
          ridePhase={ridePhase}
          driverPosition={driverPosition}
          followDriver={followDriver}
        />

        {/* Clickable Kochkor District landmark pins while planning */}
        {visibleDistrictPins.slice(0, 6).map((place) => (
          <HtmlMarker
            key={place.id}
            position={place.coords}
            zIndex={12}
            onClick={() => onSelectQuickDestination?.(place)}
          >
            <div className="flex flex-col items-center cursor-pointer group">
              <div className="mb-1 max-w-[140px] truncate rounded-lg border border-black/15 bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-[#19191C] shadow-sm group-hover:bg-[#FCE000] transition-colors">
                {place.label}
              </div>
              <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#52525B] text-white shadow group-hover:bg-[#19191C] transition-colors">
                <MapPin className="h-3.5 w-3.5" />
              </div>
            </div>
          </HtmlMarker>
        ))}

        {/* Pickup Marker (Point A / Откуда) */}
        {pickup && (
          <EndpointAddressMarker
            point={pickup}
            role="pickup"
            letter={t.pointA}
            roleLabel={t.fromBadge}
            changeLabel={t.pickOnMapShort}
            onChangeOnMap={
              ridePhase === 'planning' && onRequestPickMode
                ? () => onRequestPickMode('pickup')
                : undefined
            }
          />
        )}

        {/* Destination Marker (Point B / Куда) */}
        {destination && (
          <EndpointAddressMarker
            point={destination}
            role="destination"
            letter={t.pointB}
            roleLabel={t.toBadge}
            changeLabel={t.pickOnMapShort}
            onChangeOnMap={
              ridePhase === 'planning' && onRequestPickMode
                ? () => onRequestPickMode('destination')
                : undefined
            }
          />
        )}

        {/* Nearby available taxis while planning */}
        {ridePhase === 'planning' &&
          nearbyCars.map((car) => (
            <HtmlMarker key={car.id} position={car.position} zIndex={15} anchor="center">
              <CarSvgIcon heading={car.heading} />
            </HtmlMarker>
          ))}

        {/* Active assigned driver taxi */}
        {ridePhase !== 'planning' &&
          ridePhase !== 'searching' &&
          driverPosition && (
            <HtmlMarker position={driverPosition} zIndex={30} anchor="center">
              <div className="flex flex-col items-center">
                {driverInfo && (
                  <div className="mb-1 whitespace-nowrap rounded-lg bg-[#FCE000] px-2 py-0.5 font-mono-plate text-[11px] font-bold text-[#19191C] border border-[#19191C]/20 shadow-md">
                    {driverInfo.plateNumber}
                  </div>
                )}
                <CarSvgIcon heading={driverHeading} isPrimary />
              </div>
            </HtmlMarker>
          )}
      </LeafletMap>

      {/* Top-Left On-Map Route Address Card (Откуда / Куда) */}
      <div className="pointer-events-none absolute left-3 top-3 right-16 z-20 flex flex-col items-start gap-2">
        <div className="pointer-events-auto w-full max-w-[330px] rounded-2xl border border-black/12 bg-white/95 backdrop-blur-md p-2.5 shadow-lg space-y-1.5">
          {/* Откуда / Point A */}
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F7F8] px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => pickup && panToPoint(pickup.coords)}
              className="flex flex-1 items-start gap-2 text-left min-w-0"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FCE000] border border-[#19191C] text-[10px] font-extrabold text-[#19191C]">
                {t.pointA}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold uppercase tracking-wide text-[#76767A]">
                  {t.fromBadge}
                </div>
                <div className="truncate text-xs font-bold text-[#19191C]">
                  {pickup?.label}
                </div>
                {pickup?.address && (
                  <div className="truncate text-[10px] text-[#52525B]">
                    {pickup.address}
                  </div>
                )}
              </div>
            </button>

            {ridePhase === 'planning' && onRequestPickMode && (
              <button
                type="button"
                onClick={() =>
                  onRequestPickMode(pickingMode === 'pickup' ? null : 'pickup')
                }
                className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold transition-colors ${
                  pickingMode === 'pickup'
                    ? 'bg-[#19191C] text-[#FCE000]'
                    : 'bg-white border border-black/10 text-[#19191C] hover:bg-[#FCE000]'
                }`}
              >
                {pickingMode === 'pickup'
                  ? t.cancelPickShort
                  : t.pickOnMapShort}
              </button>
            )}
          </div>

          {/* Куда / Point B */}
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F7F8] px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => {
                if (destination) {
                  panToPoint(destination.coords);
                } else if (ridePhase === 'planning' && onRequestPickMode) {
                  onRequestPickMode('destination');
                }
              }}
              className="flex flex-1 items-start gap-2 text-left min-w-0"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#19191C] text-[10px] font-extrabold text-white">
                {t.pointB}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-[#76767A]">
                    {t.toBadge}
                  </span>
                  {destination && routeDistanceMeters > 0 && (
                    <span className="text-[10px] font-bold text-[#19191C] tabular-nums">
                      {formatDistance(routeDistanceMeters, lang)} ·{' '}
                      {formatDuration(routeDurationMillis, lang)}
                    </span>
                  )}
                </div>
                {destination ? (
                  <>
                    <div className="truncate text-xs font-bold text-[#19191C]">
                      {destination.label}
                    </div>
                    {destination.address && (
                      <div className="truncate text-[10px] text-[#52525B]">
                        {destination.address}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="truncate text-xs font-medium text-[#76767A]">
                    {t.selectDestHint}
                  </div>
                )}
              </div>
            </button>

            {ridePhase === 'planning' && onRequestPickMode && (
              <button
                type="button"
                onClick={() =>
                  onRequestPickMode(
                    pickingMode === 'destination' ? null : 'destination'
                  )
                }
                className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold transition-colors ${
                  pickingMode === 'destination'
                    ? 'bg-[#19191C] text-[#FCE000]'
                    : 'bg-white border border-black/10 text-[#19191C] hover:bg-[#FCE000]'
                }`}
              >
                {pickingMode === 'destination'
                  ? t.cancelPickShort
                  : t.pickOnMapShort}
              </button>
            )}
          </div>
        </div>

        {/* Pick-on-map instruction banner */}
        {pickingMode && (
          <div className="rounded-xl bg-[#19191C] px-3.5 py-2 text-xs font-medium text-white shadow-lg">
            {t.pickBannerPrefix}{' '}
            {pickingMode === 'pickup' ? t.pickBannerA : t.pickBannerB}
          </div>
        )}
      </div>

      {/* Map Floating Controls (Right edge) */}
      <div className="absolute right-3 top-3 z-20 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleFitDistrict}
          title={t.districtOverviewTitle}
          aria-label={t.districtOverviewTitle}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#19191C] border border-black/10 shadow-md hover:bg-[#F7F7F8] active:scale-95 transition-all"
        >
          <Compass className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={onLocateMe}
          disabled={isLocating}
          title={t.myLocationTitle}
          aria-label={t.myLocationTitle}
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#19191C] border border-black/10 shadow-md hover:bg-[#F7F7F8] active:scale-95 transition-all"
        >
          <LocateFixed
            className={`h-5 w-5 ${isLocating ? 'animate-spin' : ''}`}
          />
        </button>

        {(pickup || destination) && (
          <button
            type="button"
            onClick={handleFitRoute}
            title={t.fitRouteTitle}
            aria-label={t.fitRouteTitle}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#19191C] border border-black/10 shadow-md hover:bg-[#F7F7F8] active:scale-95 transition-all"
          >
            <Maximize2 className="h-5 w-5" />
          </button>
        )}

        {(ridePhase === 'approaching' || ridePhase === 'in_progress') && (
          <button
            type="button"
            onClick={onToggleFollowDriver}
            title={followDriver ? t.followOnTitle : t.followOffTitle}
            aria-label={t.followOffTitle}
            className={`flex h-11 w-11 items-center justify-center rounded-xl border shadow-md active:scale-95 transition-all ${
              followDriver
                ? 'bg-[#FCE000] text-[#19191C] border-[#19191C]/20'
                : 'bg-white text-[#19191C] border-black/10 hover:bg-[#F7F7F8]'
            }`}
          >
            <Crosshair className="h-5 w-5" />
          </button>
        )}
      </div>
    </div>
  );
};
