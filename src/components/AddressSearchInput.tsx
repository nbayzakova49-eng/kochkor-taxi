import React, {useCallback, useEffect, useRef, useState} from 'react';
import {useMapsLibrary} from '@vis.gl/react-google-maps';
import {
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  X,
} from 'lucide-react';
import {useAutocompleteSuggestions} from '../hooks/useAutocompleteSuggestions';
import {Language, TRANSLATIONS} from '../i18n/translations';
import {LatLngPoint, LocationPoint} from '../types/taxi';

interface AddressSearchInputProps {
  role: 'pickup' | 'destination';
  value: LocationPoint | null;
  placeholder: string;
  biasCenter: LatLngPoint;
  isPickingOnMap: boolean;
  onTogglePickOnMap: () => void;
  onSelect: (point: LocationPoint) => void;
  onClear?: () => void;
  onUseCurrentLocation?: () => void;
  isLocating?: boolean;
  nearbySuggestions?: LocationPoint[];
  lang: Language;
}

export const AddressSearchInput: React.FC<AddressSearchInputProps> = ({
  role,
  value,
  placeholder,
  biasCenter,
  isPickingOnMap,
  onTogglePickOnMap,
  onSelect,
  onClear,
  onUseCurrentLocation,
  isLocating = false,
  nearbySuggestions = [],
  lang,
}) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState(value?.label ?? '');
  const [isFocused, setIsFocused] = useState(false);
  const [fetchErrorKey, setFetchErrorKey] = useState<
    'coordsNotFound' | 'coordsFetchError' | null
  >(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const t = TRANSLATIONS[lang].addressInput;

  useEffect(() => {
    setQuery(value?.label ?? '');
  }, [value?.id, value?.label]);

  const {suggestions, isLoading, error, retry, resetSession} =
    useAutocompleteSuggestions(isFocused ? query : '', {
      language: lang,
      region: 'KG',
      includedRegionCodes: ['kg'],
      locationBias: {
        center: biasCenter,
        radius: 45000,
      },
    });

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSuggestionSelect = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const prediction = suggestion.placePrediction;
      const place = prediction.toPlace();
      setFetchErrorKey(null);

      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });

        if (!place.location) {
          setFetchErrorKey('coordsNotFound');
          return;
        }

        const label =
          place.displayName ||
          prediction.mainText?.text ||
          prediction.text.text;
        const address = place.formattedAddress || prediction.text.text;

        onSelect({
          id: place.id || prediction.placeId || `place_${Date.now()}`,
          label,
          address,
          coords: {
            lat: place.location.lat(),
            lng: place.location.lng(),
          },
        });
        setQuery(label);
        setIsFocused(false);
        resetSession();
      } catch (err: unknown) {
        const msg = String(err instanceof Error ? err.message : err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setFetchErrorKey('coordsFetchError');
        console.error('Place detail fetch halted:', err);
      }
    },
    [placesLib, onSelect, resetSession]
  );

  const fetchErrorText = fetchErrorKey ? t[fetchErrorKey] : null;

  const showDropdown =
    isFocused &&
    (suggestions.length > 0 ||
      isLoading ||
      Boolean(error) ||
      Boolean(fetchErrorText) ||
      (query.trim().length < 2 && nearbySuggestions.length > 0));

  return (
    <div ref={containerRef} className="relative">
      <div
        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors min-h-[46px] ${
          isPickingOnMap
            ? 'border-[#19191C] bg-[#FFFBEB]'
            : isFocused
              ? 'border-[#19191C] bg-white shadow-sm'
              : 'border-black/8 bg-[#F4F4F6] hover:bg-[#EEEEF1]'
        }`}
      >
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
            role === 'pickup'
              ? 'bg-[#FCE000] text-[#19191C] ring-2 ring-[#19191C]/15'
              : 'bg-[#19191C] text-white'
          }`}
          aria-hidden="true"
        >
          {role === 'pickup' ? t.pointA : t.pointB}
        </span>

        <input
          type="text"
          value={query}
          onFocus={() => setIsFocused(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isFocused) setIsFocused(true);
          }}
          placeholder={placeholder}
          aria-label={role === 'pickup' ? t.pickupAria : t.destAria}
          className="w-full min-w-0 bg-transparent text-[15px] font-medium text-[#19191C] placeholder:text-[#76767A] focus:outline-none"
        />

        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              resetSession();
              onClear?.();
            }}
            aria-label={t.clearAria}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#76767A] hover:bg-black/5 hover:text-[#19191C] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {role === 'pickup' && onUseCurrentLocation && (
          <button
            type="button"
            onClick={onUseCurrentLocation}
            disabled={isLocating}
            title={t.locateTitle}
            aria-label={t.locateTitle}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#19191C] hover:bg-black/5 disabled:opacity-50 transition-colors"
          >
            <LocateFixed
              className={`h-4 w-4 ${isLocating ? 'animate-spin' : ''}`}
            />
          </button>
        )}

        <button
          type="button"
          onClick={onTogglePickOnMap}
          title={isPickingOnMap ? t.pickOnMapCancel : t.pickOnMapTitle}
          className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
            isPickingOnMap
              ? 'bg-[#19191C] text-white'
              : 'bg-white text-[#19191C] border border-black/10 hover:bg-black/5'
          }`}
        >
          {t.mapBtn}
        </button>
      </div>

      {showDropdown && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-xl">
          {isLoading && (
            <div className="px-4 py-3 text-sm text-[#76767A]">{t.searching}</div>
          )}

          {(error || fetchErrorText) && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-red-700 bg-red-50">
              <span>{fetchErrorText || t.suggestionsError}</span>
              {error && (
                <button
                  type="button"
                  onClick={retry}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#19191C] border border-black/10 hover:bg-black/5 shrink-0"
                >
                  <RefreshCw className="h-3 w-3" />
                  {t.retry}
                </button>
              )}
            </div>
          )}

          {!isLoading && suggestions.length > 0 && (
            <ul className="max-h-60 overflow-y-auto divide-y divide-black/5">
              {suggestions.map((s) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                const main = pred.mainText?.text || pred.text.text;
                const secondary = pred.secondaryText?.text || '';
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onClick={() => void handleSuggestionSelect(s)}
                      className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[#F7F7F8] transition-colors min-h-[48px]"
                    >
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#76767A]" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-[#19191C]">
                          {main}
                        </div>
                        {secondary && (
                          <div className="truncate text-xs text-[#76767A]">
                            {secondary}
                          </div>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!isLoading &&
            suggestions.length === 0 &&
            query.trim().length < 2 &&
            nearbySuggestions.length > 0 && (
              <div>
                <div className="px-4 pt-2.5 pb-1 text-xs font-medium text-[#76767A]">
                  {t.districtPlacesTitle}
                </div>
                <ul className="max-h-56 overflow-y-auto divide-y divide-black/5">
                  {nearbySuggestions.map((place) => (
                    <li key={place.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(place);
                          setQuery(place.label);
                          setIsFocused(false);
                        }}
                        className="flex w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-[#F7F7F8] transition-colors min-h-[44px]"
                      >
                        <Navigation className="mt-0.5 h-4 w-4 shrink-0 text-[#76767A]" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-[#19191C]">
                            {place.label}
                          </div>
                          {place.address && (
                            <div className="truncate text-xs text-[#76767A]">
                              {place.address}
                            </div>
                          )}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
        </div>
      )}
    </div>
  );
};
