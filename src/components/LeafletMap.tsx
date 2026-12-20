/**
 * Небольшая обёртка над Leaflet (карта OpenStreetMap) для React:
 * <LeafletMap> создаёт карту, <HtmlMarker> рисует на ней любую разметку React,
 * <MapPolyline> — линию маршрута. Ключи и платные сервисы не нужны.
 */
import React, {createContext, useContext, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {TILE_ATTRIBUTION, TILE_URL, type MapBounds} from '../lib/osm';
import type {LatLngPoint} from '../types/taxi';

const MapContext = createContext<L.Map | null>(null);

export function useLeafletMap(): L.Map | null {
  return useContext(MapContext);
}

export interface FitPadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export function fitMapBounds(map: L.Map, b: MapBounds, pad: FitPadding) {
  const bounds = L.latLngBounds([b.south, b.west], [b.north, b.east]);
  if (!bounds.isValid()) return;
  map.fitBounds(bounds, {
    paddingTopLeft: [pad.left, pad.top],
    paddingBottomRight: [pad.right, pad.bottom],
    maxZoom: 16,
  });
}

interface LeafletMapProps {
  center: LatLngPoint;
  zoom: number;
  onClick?: (p: LatLngPoint) => void;
  /** Курсор-прицел, пока пользователь выбирает точку. */
  crosshair?: boolean;
  /** Ref, в который попадёт сама карта (для кнопок вне карты). */
  mapRef?: React.MutableRefObject<L.Map | null>;
  children?: React.ReactNode;
  className?: string;
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  center,
  zoom,
  onClick,
  crosshair = false,
  mapRef,
  children,
  className,
}) => {
  const divRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  useEffect(() => {
    if (!divRef.current) return;
    const m = L.map(divRef.current, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: false,
      attributionControl: true,
    });
    m.attributionControl.setPrefix(
      '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>'
    );
    L.tileLayer(TILE_URL, {maxZoom: 19, attribution: TILE_ATTRIBUTION}).addTo(m);
    L.control.zoom({position: 'bottomright'}).addTo(m);
    m.on('click', (ev: L.LeafletMouseEvent) => {
      onClickRef.current?.({lat: ev.latlng.lat, lng: ev.latlng.lng});
    });
    // Карта внутри блока, который меняет размер: пересчитать плитки.
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(divRef.current);
    setMap(m);
    if (mapRef) mapRef.current = m;
    return () => {
      ro.disconnect();
      if (mapRef) mapRef.current = null;
      m.remove();
    };
    // Карта создаётся один раз; центр и зум дальше меняет сам код.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={divRef}
      className={className}
      style={{
        width: '100%',
        height: '100%',
        cursor: crosshair ? 'crosshair' : undefined,
      }}
    >
      {map && <MapContext.Provider value={map}>{children}</MapContext.Provider>}
    </div>
  );
};

interface HtmlMarkerProps {
  position: LatLngPoint;
  zIndex?: number;
  title?: string;
  onClick?: () => void;
  /** Где точка привязки: внизу по центру (булавка) или в центре (машина). */
  anchor?: 'bottom' | 'center';
  children: React.ReactNode;
}

/** Маркер с произвольной разметкой React. */
export const HtmlMarker: React.FC<HtmlMarkerProps> = ({
  position,
  zIndex = 0,
  title,
  onClick,
  anchor = 'bottom',
  children,
}) => {
  const map = useLeafletMap();
  const [el, setEl] = useState<HTMLElement | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  useEffect(() => {
    if (!map) return;
    const icon = L.divIcon({
      html: '',
      className: 'vput-html-marker',
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });
    const marker = L.marker([position.lat, position.lng], {
      icon,
      title,
      zIndexOffset: zIndex * 100,
      keyboard: false,
      bubblingMouseEvents: false,
    });
    marker.on('click', () => onClickRef.current?.());
    marker.addTo(map);
    markerRef.current = marker;
    setEl(marker.getElement() ?? null);
    return () => {
      marker.remove();
      markerRef.current = null;
      setEl(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  useEffect(() => {
    markerRef.current?.setLatLng([position.lat, position.lng]);
  }, [position.lat, position.lng]);

  useEffect(() => {
    markerRef.current?.setZIndexOffset(zIndex * 100);
  }, [zIndex]);

  if (!el) return null;
  return createPortal(
    <div
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        transform:
          anchor === 'bottom' ? 'translate(-50%, -100%)' : 'translate(-50%, -50%)',
        cursor: onClick ? 'pointer' : 'default',
      }}
    >
      {children}
    </div>,
    el
  );
};

interface MapPolylineProps {
  path: LatLngPoint[];
  color: string;
  weight: number;
  opacity?: number;
}

export const MapPolyline: React.FC<MapPolylineProps> = ({
  path,
  color,
  weight,
  opacity = 1,
}) => {
  const map = useLeafletMap();
  const lineRef = useRef<L.Polyline | null>(null);

  useEffect(() => {
    if (!map) return;
    const line = L.polyline([], {color, weight, opacity, interactive: false});
    line.addTo(map);
    lineRef.current = line;
    return () => {
      line.remove();
      lineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);

  useEffect(() => {
    lineRef.current?.setLatLngs(path.map((p) => L.latLng(p.lat, p.lng)));
  }, [path]);

  useEffect(() => {
    lineRef.current?.setStyle({color, weight, opacity});
  }, [color, weight, opacity]);

  return null;
};
