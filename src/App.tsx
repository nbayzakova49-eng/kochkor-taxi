import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  FastForward,
  History,
  MapPin,
  MessageSquare,
  MessageCircle,
  Phone,
  QrCode,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {AddressSearchInput} from './components/AddressSearchInput';
import {DriverChatModal} from './components/DriverChatModal';
import {PaymentModal} from './components/PaymentModal';
import {RideHistoryDrawer} from './components/RideHistoryDrawer';
import {SupportChatbot} from './components/SupportChatbot';
import {TariffVisual} from './components/TariffVisual';
import {
  CHAT_ENABLED,
  DISPATCH_PHONE,
  DISPATCH_WHATSAPP,
  buildWhatsappUrl,
  splitFare,
} from './config';
import {NearbyCar, TaxiMap} from './components/TaxiMap';
import {
  calculateBearing,
  calculateTariffPrice,
  createDriverForTariff,
  DEFAULT_CENTER,
  DEFAULT_SAVED_CARDS,
  haversineMeters,
  interpolatePath,
  RIDE_PREFERENCES,
  TARIFFS,
} from './data/tariffs';
import {useKochkorDistrict} from './hooks/useKochkorDistrict';
import {useLivePassengerOrder} from './hooks/useLivePassengerOrder';
import {LIVE_TEXTS} from './i18n/liveTexts';
import {useNearbyPlaces} from './hooks/useNearbyPlaces';
import {useRouteCalculator} from './hooks/useRouteCalculator';
import {
  formatDistance,
  formatDuration,
  formatPaymentSummary,
  formatSom,
  getInitialLanguage,
  getLocaleCode,
  Language,
  STORAGE_LANG_KEY,
  TRANSLATIONS,
} from './i18n/translations';
import {
  ChatMessage,
  DriverInfo,
  LatLngPoint,
  LocationPoint,
  PaymentSelection,
  RidePhase,
  RideRecord,
  SavedCard,
  TariffId,
} from './types/taxi';

const API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

const STORAGE_CARDS_KEY = 'vput_kg_saved_cards_v1';
const STORAGE_HISTORY_KEY = 'vput_kg_ride_history_v1';
const STORAGE_PAYMENT_KEY = 'vput_kg_payment_pref_v1';
const STORAGE_CONTACT_KEY = 'vput_kg_contact_v1';
// Real drivers get a circle with the first letter of their name (no stock photo).
function initialAvatarUrl(name: string): string {
  const letter = (name.trim()[0] || '?').toUpperCase().replace(/[<>&"']/g, '?');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="48" fill="#FCE000"/><text x="48" y="62" font-family="Arial,sans-serif" font-size="44" font-weight="700" text-anchor="middle" fill="#19191C">${letter}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
// Average speed used to estimate the arrival time of a real driver.
const LIVE_ETA_SPEED_KMH = 30;

const LANGUAGES: Language[] = ['ky', 'ru', 'en'];

// Used when the Routes API cannot build a route: straight-line distance times a
// road-winding factor, at an average district driving speed.
const ROAD_WINDING_FACTOR = 1.3;
const FALLBACK_SPEED_KMH = 35;

function readStoredJson<T>(key: string, isValid: (value: unknown) => value is T): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValid(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isSavedCardList(value: unknown): value is SavedCard[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (c) =>
        c &&
        typeof c.id === 'string' &&
        typeof c.last4 === 'string' &&
        typeof c.brand === 'string'
    )
  );
}

function isPaymentSelection(value: unknown): value is PaymentSelection {
  const v = value as PaymentSelection | null;
  return Boolean(v) && (v!.type === 'cash' || v!.type === 'card' || v!.type === 'qr');
}

function isRideHistory(value: unknown): value is RideRecord[] {
  return (
    Array.isArray(value) &&
    value.every(
      (r) =>
        r &&
        typeof r.id === 'string' &&
        typeof r.totalPrice === 'number' &&
        r.pickupCoords &&
        r.destinationCoords
    )
  );
}

// Машины рядом не показываются: свободные водители не передают GPS до заказа.
const NO_NEARBY_CARS: NearbyCar[] = [];

function TaxiWebsiteContent() {
  const [lang, setLang] = useState<Language>(getInitialLanguage);
  const t = TRANSLATIONS[lang];

  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Persist language preference and sync document metadata
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // ignore
    }
    document.documentElement.lang = lang;
    document.title = TRANSLATIONS[lang].docTitle;
  }, [lang]);

  // Kochkor District data from Places API (New)
  const {
    center: districtCenter,
    viewport: districtViewport,
    settlements: districtSettlements,
  } = useKochkorDistrict(lang);

  // Location state
  const [pickup, setPickup] = useState<LocationPoint>(() => {
    const initialT = TRANSLATIONS[getInitialLanguage()];
    return {
      id: 'default_kochkor_pickup',
      label: initialT.booking.defaultPickupLabel,
      address: initialT.booking.defaultPickupAddress,
      coords: DEFAULT_CENTER,
    };
  });
  const [destination, setDestination] = useState<LocationPoint | null>(null);
  const [pickingMode, setPickingMode] = useState<
    'pickup' | 'destination' | null
  >(null);
  const [isLocating, setIsLocating] = useState(false);
  const userEditedPickupRef = useRef(false);

  // Update default pickup or GPS pickup label when switching site language
  useEffect(() => {
    setPickup((prev) => {
      if (prev.id === 'default_kochkor_pickup') {
        return {
          ...prev,
          label: t.booking.defaultPickupLabel,
          address: t.booking.defaultPickupAddress,
        };
      }
      if (prev.id.startsWith('gps_')) {
        return {
          ...prev,
          label: t.booking.gpsLabel,
        };
      }
      return prev;
    });
  }, [t.booking.defaultPickupLabel, t.booking.defaultPickupAddress, t.booking.gpsLabel]);

  // Tariff & Preferences
  const [selectedTariffId, setSelectedTariffId] =
    useState<TariffId>('economy');
  const [selectedPrefs, setSelectedPrefs] = useState<string[]>([]);
  const [showPrefs, setShowPrefs] = useState(false);

  // Payment state
  const [savedCards, setSavedCards] = useState<SavedCard[]>(
    () => readStoredJson(STORAGE_CARDS_KEY, isSavedCardList) ?? DEFAULT_SAVED_CARDS
  );

  const [paymentSelection, setPaymentSelection] = useState<PaymentSelection>(
    () => {
      const stored = readStoredJson(STORAGE_PAYMENT_KEY, isPaymentSelection);
      const cards = readStoredJson(STORAGE_CARDS_KEY, isSavedCardList) ?? DEFAULT_SAVED_CARDS;
      if (stored) {
        // A saved card selection must still point to an existing card.
        if (stored.type !== 'card' || cards.some((c) => c.id === stored.cardId)) {
          return stored;
        }
      }
      return {type: 'card', cardId: cards[0].id};
    }
  );
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);

  // History
  const [rideHistory, setRideHistory] = useState<RideRecord[]>(
    () => readStoredJson(STORAGE_HISTORY_KEY, isRideHistory) ?? []
  );
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);

  // Active Ride State Machine
  const [ridePhase, setRidePhase] = useState<RidePhase>('planning');
  const [driverInfo, setDriverInfo] = useState<DriverInfo | null>(null);
  const [driverSpawnCoords, setDriverSpawnCoords] =
    useState<LatLngPoint | null>(null);
  const [driverPosition, setDriverPosition] = useState<LatLngPoint | null>(
    null
  );
  const [driverHeading, setDriverHeading] = useState<number>(0);
  const [followDriver, setFollowDriver] = useState<boolean>(true);
  const [tripProgress, setTripProgress] = useState<number>(0);
  const [approachProgress, setApproachProgress] = useState<number>(0);
  const [fastMode, setFastMode] = useState<boolean>(false);

  // Chat & Call state
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [showDriverPhone, setShowDriverPhone] = useState(false);
  const [shareStatus, setShareStatus] = useState<'copied' | 'failed' | null>(null);

  // Completion / Payment settlement state
  const [tipAmount, setTipAmount] = useState<number>(0);
  const [ratingGiven, setRatingGiven] = useState<number>(5);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [cashConfirmed, setCashConfirmed] = useState<boolean>(false);

  // Real orders (Supabase). Without settings the site stays a demo.
  const live = useLivePassengerOrder();
  const isLive = live.enabled;
  const liveOrder = live.order;
  const lt = LIVE_TEXTS[lang];
  const [passengerName, setPassengerName] = useState<string>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_CONTACT_KEY) || '{}').name || '';
    } catch {
      return '';
    }
  });
  const [passengerPhone, setPassengerPhone] = useState<string>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_CONTACT_KEY) || '{}').phone || '';
    } catch {
      return '';
    }
  });
  const [driverComment, setDriverComment] = useState('');
  const [whatsappError, setWhatsappError] = useState<string | null>(null);
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_CONTACT_KEY,
        JSON.stringify({name: passengerName, phone: passengerPhone})
      );
    } catch {
      // ignore
    }
  }, [passengerName, passengerPhone]);

  // Оплата картой в приложении появится после договора с платёжной
  // системой. Сейчас — наличными или по QR водителю (в обоих режимах).
  useEffect(() => {
    if (paymentSelection.type === 'card') {
      setPaymentSelection({type: 'cash', cashChange: 'exact'});
    }
  }, [paymentSelection.type]);

  // Idle nearby cars


  // Quota listener
  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  // Persist cards, payment, and history
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CARDS_KEY, JSON.stringify(savedCards));
    } catch {
      // ignore
    }
  }, [savedCards]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_PAYMENT_KEY,
        JSON.stringify(paymentSelection)
      );
    } catch {
      // ignore
    }
  }, [paymentSelection]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(rideHistory));
    } catch {
      // ignore
    }
  }, [rideHistory]);

  // Real Places API (New) nearby places + Kochkor settlements
  const {places: nearbyPlaces} = useNearbyPlaces(pickup.coords, lang);

  const quickDestinations = useMemo(() => {
    const combined = [...districtSettlements, ...nearbyPlaces];
    const seenIds: Record<string, boolean> = {};
    const unique: LocationPoint[] = [];
    for (const item of combined) {
      const key = item.label.trim().toLowerCase();
      if (!seenIds[key] && key !== pickup.label.trim().toLowerCase()) {
        seenIds[key] = true;
        unique.push(item);
      }
    }
    return unique.slice(0, 8);
  }, [districtSettlements, nearbyPlaces, pickup.label]);

  // Main Route calculation (pickup -> destination)
  const {
    route: mainRoute,
    isLoading: isRouteLoading,
    error: routeError,
    retry: retryRoute,
  } = useRouteCalculator(
    pickup.coords,
    destination ? destination.coords : null,
    lang
  );

  // Approach Route calculation (driverSpawnCoords -> pickup)
  const {route: approachRoute} = useRouteCalculator(
    ridePhase === 'approaching' || ridePhase === 'searching'
      ? driverSpawnCoords
      : null,
    ridePhase === 'approaching' || ridePhase === 'searching'
      ? pickup.coords
      : null,
    lang
  );


  // Searching -> Approaching transition
  useEffect(() => {
    if (isLive || ridePhase !== 'searching') return;
    const timer = window.setTimeout(() => {
      setRidePhase('approaching');
      setApproachProgress(0);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [ridePhase]);

  // Real-time vehicle animation during 'approaching'
  const approachPathRef = useRef<LatLngPoint[]>([]);
  useEffect(() => {
    if (approachRoute?.path && approachRoute.path.length >= 2) {
      approachPathRef.current = approachRoute.path;
    } else if (driverSpawnCoords) {
      approachPathRef.current = [driverSpawnCoords, pickup.coords];
    }
  }, [approachRoute, driverSpawnCoords, pickup.coords]);

  useEffect(() => {
    if (isLive || ridePhase !== 'approaching') return;
    const stepMs = 100;
    const totalMs = fastMode ? 5500 : 18000;
    const increment = stepMs / totalMs;

    const interval = window.setInterval(() => {
      setApproachProgress((prev) => {
        const next = Math.min(1, prev + increment);
        const {position, heading} = interpolatePath(
          approachPathRef.current,
          next
        );
        setDriverPosition(position);
        setDriverHeading(heading);

        if (next >= 1) {
          window.clearInterval(interval);
          setRidePhase('arrived');
        }
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(interval);
  }, [ridePhase, fastMode]);

  // Real-time vehicle animation during 'in_progress'
  const mainPathRef = useRef<LatLngPoint[]>([]);
  useEffect(() => {
    if (mainRoute?.path && mainRoute.path.length >= 2) {
      mainPathRef.current = mainRoute.path;
    } else if (destination) {
      mainPathRef.current = [pickup.coords, destination.coords];
    }
  }, [mainRoute, pickup.coords, destination]);

  useEffect(() => {
    if (isLive || ridePhase !== 'in_progress') return;
    const stepMs = 100;
    const totalMs = fastMode ? 7000 : 24000;
    const increment = stepMs / totalMs;

    const interval = window.setInterval(() => {
      setTripProgress((prev) => {
        const next = Math.min(1, prev + increment);
        const {position, heading} = interpolatePath(mainPathRef.current, next);
        setDriverPosition(position);
        setDriverHeading(heading);

        if (next >= 1) {
          window.clearInterval(interval);
          setRidePhase('completed');
        }
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(interval);
  }, [ridePhase, fastMode]);

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userEditedPickupRef.current = true;
        const coords: LatLngPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setPickup({
          id: `gps_${Date.now()}`,
          label: TRANSLATIONS[lang].booking.gpsLabel,
          address: `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
          coords,
        });
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
      },
      {enableHighAccuracy: true, timeout: 7000}
    );
  }, [lang]);

  const handleSwapEndpoints = () => {
    if (!destination) return;
    userEditedPickupRef.current = true;
    const prevPickup = pickup;
    setPickup(destination);
    setDestination(prevPickup);
  };

  const scrollToBooking = () => {
    document.getElementById('booking')?.scrollIntoView({behavior: 'smooth'});
  };

  const selectedTariff = useMemo(
    () => TARIFFS.find((tItem) => tItem.id === selectedTariffId) ?? TARIFFS[0],
    [selectedTariffId]
  );

  const selectedTariffName = t.tariffs[selectedTariff.id].name;

  // If the Routes API failed (or found no route), estimate from the straight
  // line so the fare is not silently reduced to the minimum fare.
  const fallbackDistanceMeters =
    destination && !isRouteLoading && !mainRoute
      ? Math.round(
          haversineMeters(pickup.coords, destination.coords) * ROAD_WINDING_FACTOR
        )
      : 0;
  const routeDistanceMeters =
    mainRoute?.distanceMeters || fallbackDistanceMeters;
  const routeDurationMillis =
    mainRoute?.durationMillis ||
    (fallbackDistanceMeters
      ? Math.round((fallbackDistanceMeters / (FALLBACK_SPEED_KMH * 1000)) * 3_600_000)
      : 0);

  const tariffPrices = useMemo(() => {
    const mapObj: Record<TariffId, number> = {
      economy: 90,
      together: 50,
      comfort: 130,
      comfort_plus: 180,
      cargo: 400,
      food: 100,
    };
    TARIFFS.forEach((item) => {
      if (destination && routeDistanceMeters > 0) {
        mapObj[item.id] = calculateTariffPrice(
          item,
          routeDistanceMeters,
          routeDurationMillis,
          selectedPrefs
        );
      } else {
        mapObj[item.id] =
          item.minFare +
          RIDE_PREFERENCES.filter((p) => selectedPrefs.includes(p.id)).reduce(
            (s, p) => s + p.priceDelta,
            0
          );
      }
    });
    return mapObj;
  }, [destination, routeDistanceMeters, routeDurationMillis, selectedPrefs]);

  // While a real order exists, show the price saved in the order.
  const activePrice = isLive && liveOrder ? liveOrder.price : tariffPrices[selectedTariffId];

  const paymentSummary = useMemo(
    () => formatPaymentSummary(paymentSelection, savedCards, lang),
    [paymentSelection, savedCards, lang]
  );

  const resetRideState = () => {
    setRidePhase('planning');
    setDriverInfo(null);
    setDriverPosition(null);
    setDriverSpawnCoords(null);
    setTripProgress(0);
    setApproachProgress(0);
    setShowDriverPhone(false);
  };

  // Apply every status update of the real order to the screen.
  useEffect(() => {
    if (!isLive || !liveOrder) return;

    if (liveOrder.status === 'cancelled') {
      if (liveOrder.cancelled_by === 'driver') setLiveNotice(lt.cancelledByDriver);
      else if (liveOrder.cancelled_by === 'dispatcher') setLiveNotice(lt.cancelledByDispatcher);
      else if (liveOrder.cancelled_by === 'system') setLiveNotice(lt.cancelledBySystem);
      live.clearOrder();
      resetRideState();
      return;
    }

    // After a page reload: restore the addresses of the active order.
    if (ridePhase === 'planning') {
      userEditedPickupRef.current = true;
      setPickup({
        id: `live_p_${liveOrder.id}`,
        label: liveOrder.pickup_label,
        address: liveOrder.pickup_label,
        coords: {lat: liveOrder.pickup_lat, lng: liveOrder.pickup_lng},
      });
      setDestination({
        id: `live_d_${liveOrder.id}`,
        label: liveOrder.dest_label,
        address: liveOrder.dest_label,
        coords: {lat: liveOrder.dest_lat, lng: liveOrder.dest_lng},
      });
      setSelectedTariffId(liveOrder.tariff_id);
      setCashConfirmed(liveOrder.payment_type !== 'cash');
    }

    const d = liveOrder.driver;
    if (d) {
      setDriverInfo({
        name: d.name || '—',
        rating: (d.rating ?? 5).toFixed(1),
        tripsCount: d.trips_count,
        carModel: d.car_model,
        carColor: d.car_color,
        plateNumber: d.plate_number,
        avatarUrl: initialAvatarUrl(d.name || ''),
        phone: d.phone,
      });
      if (d.lat != null && d.lng != null) {
        const pos = {lat: d.lat, lng: d.lng};
        setDriverPosition(pos);
        setDriverHeading(d.heading ?? 0);
        const target =
          liveOrder.status === 'in_progress'
            ? {lat: liveOrder.dest_lat, lng: liveOrder.dest_lng}
            : {lat: liveOrder.pickup_lat, lng: liveOrder.pickup_lng};
        if (liveOrder.status === 'in_progress') {
          const total = haversineMeters(
            {lat: liveOrder.pickup_lat, lng: liveOrder.pickup_lng},
            target
          );
          const left = haversineMeters(pos, target);
          setTripProgress(total > 0 ? Math.min(1, Math.max(0, 1 - left / total)) : 0);
        }
      }
    }

    const phaseByStatus: Record<string, RidePhase> = {
      searching: 'searching',
      accepted: 'approaching',
      arrived: 'arrived',
      in_progress: 'in_progress',
      completed: 'completed',
    };
    setRidePhase(phaseByStatus[liveOrder.status] ?? 'planning');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveOrder]);

  const handleOrderLive = async () => {
    if (!destination) return;
    setLiveNotice(null);
    const ok = await live.createOrder({
      passengerName: passengerName.trim(),
      passengerPhone: passengerPhone.trim(),
      pickupLabel: pickup.label,
      pickupLat: pickup.coords.lat,
      pickupLng: pickup.coords.lng,
      destLabel: destination.label,
      destLat: destination.coords.lat,
      destLng: destination.coords.lng,
      tariffId: selectedTariffId,
      preferences: selectedPrefs,
      price: activePrice,
      distanceMeters: routeDistanceMeters,
      durationSeconds: routeDurationMillis / 1000,
      paymentType: paymentSelection.type,
      cashChange: paymentSelection.cashChange,
      comment: driverComment,
    });
    if (!ok) return;
    setDriverInfo(null);
    setDriverPosition(null);
    setDriverSpawnCoords(null);
    setTipAmount(0);
    setRatingGiven(5);
    setSelectedTags([]);
    setCashConfirmed(paymentSelection.type !== 'cash');
    setFollowDriver(true);
    setShowDriverPhone(false);
    setTripProgress(0);
    setApproachProgress(0);
    setDriverComment('');
  };

  const fareSplit = splitFare(activePrice);
  const commentPlaceholder =
    selectedTariff.kind === 'cargo'
      ? lt.commentCargo
      : selectedTariff.kind === 'delivery'
        ? lt.commentFood
        : lt.commentPlaceholder;

  /** Ready-made WhatsApp message with the whole order for the dispatcher. */
  const buildOrderWhatsappUrl = (): string | null => {
    if (!destination || !DISPATCH_WHATSAPP) return null;
    const mapLink = (p: LatLngPoint) =>
      `https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
    const prefs = RIDE_PREFERENCES.filter((p) => selectedPrefs.includes(p.id))
      .map((p) => t.preferences[p.id] ?? p.label)
      .join(', ');
    const lines = [
      `*${lt.msgTitle} — ${selectedTariffName}*`,
      `${lt.msgFrom}: ${pickup.label} (${lt.msgMapPoint}: ${mapLink(pickup.coords)})`,
      `${lt.msgTo}: ${destination.label} (${lt.msgMapPoint}: ${mapLink(destination.coords)})`,
      routeDistanceMeters > 0
        ? `${lt.msgDistance}: ${formatDistance(routeDistanceMeters, lang)}`
        : '',
      `${lt.msgPrice}: ${formatSom(activePrice, lang)}`,
      `${lt.msgSplit}: ${lt.splitOrg} ${formatSom(fareSplit.org, lang)}, ${lt.splitDriver} ${formatSom(fareSplit.driver, lang)}`,
      prefs ? `${lt.msgPrefs}: ${prefs}` : '',
      `${lt.msgPayment}: ${paymentSummary}`,
      driverComment.trim() ? `${lt.msgComment}: ${driverComment.trim()}` : '',
      passengerName.trim() ? `${lt.msgName}: ${passengerName.trim()}` : '',
      passengerPhone.trim() ? `${lt.msgPhone}: ${passengerPhone.trim()}` : '',
    ].filter(Boolean);
    return buildWhatsappUrl(lines.join('\n'));
  };

  const handleOrderWhatsapp = () => {
    if (
      passengerName.trim().length < 1 ||
      passengerPhone.replace(/\D/g, '').length < 9
    ) {
      setWhatsappError(lt.phoneError);
      return;
    }
    const url = buildOrderWhatsappUrl();
    if (!url) return;
    setWhatsappError(null);
    setLastWhatsappUrl(url);
    window.open(url, '_blank', 'noopener');
    if (!isLive) setRidePhase('sent');
  };

  const handleOrderTaxi = () => {
    if (isLive) {
      void handleOrderLive();
      return;
    }
    // Без базы заказов (Supabase) заявка уходит диспетчеру в WhatsApp.
    handleOrderWhatsapp();
  };

  const handleNewWhatsappOrder = () => {
    setRidePhase('planning');
    setDriverComment('');
    setLastWhatsappUrl(null);
  };

  const handleCancelRide = () => {
    if (isLive) {
      void live.cancelOrder().then((ok) => {
        if (ok) resetRideState();
      });
      return;
    }
    setRidePhase('planning');
    setDriverInfo(null);
    setDriverPosition(null);
    setDriverSpawnCoords(null);
    setTripProgress(0);
    setApproachProgress(0);
    setShowDriverPhone(false);
  };

  const handleStartTrip = () => {
    setDriverPosition(pickup.coords);
    setTripProgress(0);
    setRidePhase('in_progress');
  };

  const handleSendChat = (text: string) => {
    const locale = getLocaleCode(lang);
    const now = new Date().toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
    });
    setChatMessages((prev) => [
      ...prev,
      {id: `u_${Date.now()}`, sender: 'user', text, time: now},
    ]);
    const repliesPool = t.driverChat.autoReplies;
    window.setTimeout(() => {
      const reply = repliesPool[Math.floor(Math.random() * repliesPool.length)];
      setChatMessages((prev) => [
        ...prev,
        {
          id: `d_${Date.now()}`,
          sender: 'driver',
          text: reply,
          time: new Date().toLocaleTimeString(locale, {
            hour: '2-digit',
            minute: '2-digit',
          }),
        },
      ]);
    }, 900);
  };

  const handleShareTrip = async () => {
    if (!driverInfo || !destination) return;
    const car = `${driverInfo.carColor} ${driverInfo.carModel}`.trim();
    const text = t.inProgress.shareText(
      car,
      driverInfo.plateNumber,
      driverInfo.name,
      destination.label
    );
    const url = `https://www.google.com/maps/search/?api=1&query=${destination.coords.lat},${destination.coords.lng}`;
    try {
      if (navigator.share) {
        await navigator.share({title: t.brandName, text, url});
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setShareStatus('copied');
    } catch (err) {
      // The user closing the share sheet is not an error.
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setShareStatus('failed');
    }
  };

  useEffect(() => {
    if (!shareStatus) return;
    const timer = window.setTimeout(() => setShareStatus(null), 2500);
    return () => window.clearTimeout(timer);
  }, [shareStatus]);

  const handleDeleteRide = (rideId: string) => {
    setRideHistory((prev) => prev.filter((r) => r.id !== rideId));
  };

  const handleClearHistory = () => {
    setRideHistory([]);
  };

  const handleFinishAndSave = () => {
    if (isLive) {
      void live.rateOrder(ratingGiven, tipAmount);
      live.clearOrder();
    }
    if (destination && driverInfo) {
      const record: RideRecord = {
        id: `ride_${Date.now()}`,
        createdAt: new Date().toISOString(),
        pickupLabel: pickup.label,
        destinationLabel: destination.label,
        pickupCoords: pickup.coords,
        destinationCoords: destination.coords,
        tariffId: selectedTariffId,
        tariffName: selectedTariffName,
        totalPrice: activePrice,
        tipAmount,
        paymentSummary,
        paymentType: paymentSelection.type,
        distanceMeters: routeDistanceMeters || 1200,
        durationMillis: routeDurationMillis || 360000,
        driverName: driverInfo.name,
        driverCar: `${driverInfo.carColor} ${driverInfo.carModel}`.trim(),
        ratingGiven,
      };
      setRideHistory((prev) => [record, ...prev].slice(0, 20));
    }
    setRidePhase('planning');
    setDriverInfo(null);
    setDriverPosition(null);
    setDriverSpawnCoords(null);
    setDestination(null);
    setTripProgress(0);
    setApproachProgress(0);
  };

  const handleRepeatRide = (ride: RideRecord) => {
    userEditedPickupRef.current = true;
    setPickup({
      id: `repeat_p_${Date.now()}`,
      label: ride.pickupLabel,
      address: ride.pickupLabel,
      coords: ride.pickupCoords,
    });
    setDestination({
      id: `repeat_d_${Date.now()}`,
      label: ride.destinationLabel,
      address: ride.destinationLabel,
      coords: ride.destinationCoords,
    });
    setSelectedTariffId(ride.tariffId);
    setRidePhase('planning');
    scrollToBooking();
  };

  const liveApproachMeters =
    isLive && driverPosition
      ? Math.round(haversineMeters(driverPosition, pickup.coords) * ROAD_WINDING_FACTOR)
      : null;
  const liveTripMeters =
    isLive && driverPosition && destination
      ? Math.round(haversineMeters(driverPosition, destination.coords) * ROAD_WINDING_FACTOR)
      : null;
  const etaMinsFor = (meters: number) =>
    Math.max(1, Math.ceil((meters / 1000 / LIVE_ETA_SPEED_KMH) * 60));

  const remainingApproachMins =
    liveApproachMeters != null
      ? etaMinsFor(liveApproachMeters)
      : Math.max(1, Math.ceil(selectedTariff.etaMins * (1 - approachProgress)));
  const remainingApproachMeters =
    liveApproachMeters != null
      ? Math.max(20, liveApproachMeters)
      : approachRoute?.distanceMeters != null
      ? Math.max(
          20,
          Math.round(approachRoute.distanceMeters * (1 - approachProgress))
        )
      : Math.max(
          20,
          Math.round(
            haversineMeters(driverPosition ?? pickup.coords, pickup.coords)
          )
        );

  const remainingTripMins =
    liveTripMeters != null
      ? etaMinsFor(liveTripMeters)
      : Math.max(1, Math.ceil((routeDurationMillis / 60000) * (1 - tripProgress)));
  const remainingTripMeters =
    liveTripMeters != null
      ? Math.max(50, liveTripMeters)
      : Math.max(50, Math.round(routeDistanceMeters * (1 - tripProgress)));

  return (
    <div id="top" className="min-h-screen bg-[#F7F7F8] text-[#19191C] flex flex-col">
      {/* Tier 2 Demo Key Quota Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-40 border-b border-black/8 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand wordmark */}
          <a
            href="#top"
            className="font-display text-xl font-extrabold tracking-tight text-[#19191C] whitespace-nowrap shrink-0"
          >
            {t.brandName}
          </a>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav
            aria-label={t.nav.ariaLabel}
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#52525B]"
          >
            <a
              href="#booking"
              className="hover:text-[#19191C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.booking}
            </a>
            <a
              href="#tariffs"
              className="hover:text-[#19191C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.tariffs}
            </a>
            <a
              href="#routes"
              className="hover:text-[#19191C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.routes}
            </a>
            <a
              href="#payments"
              className="hover:text-[#19191C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.payments}
            </a>
          </nav>

          {/* Zone 3: Language Switcher + Primary Action */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div
              role="group"
              aria-label="Language"
              className="flex items-center rounded-xl border border-black/10 bg-[#F4F4F6] p-1 shrink-0"
            >
              {LANGUAGES.map((code) => {
                const active = lang === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`rounded-lg px-2 sm:px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 min-h-[32px] ${
                      active
                        ? 'bg-[#19191C] text-[#FCE000]'
                        : 'text-[#52525B] hover:text-[#19191C]'
                    }`}
                  >
                    {TRANSLATIONS[code].langShort}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#19191C] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-black transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <History className="h-4 w-4 text-[#FCE000]" />
              <span className="hidden sm:inline">{t.nav.myRides}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* SECTION 1: HERO & INTERACTIVE BOOKING WORKBENCH */}
        <section
          id="booking"
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 pb-12 lg:pt-10 lg:pb-16"
        >
          {/* Editorial Hero Title Block */}
          <div className="mb-8 max-w-3xl">
            <div className="mb-2 text-xs sm:text-sm font-medium text-[#76767A]">
              {t.hero.eyebrow}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-extrabold tracking-tight text-[#19191C] leading-[1.1] text-balance">
              {t.hero.title}
            </h1>
            <p className="mt-3 text-base sm:text-lg text-[#52525B] leading-relaxed max-w-2xl">
              {t.hero.subtitle}
            </p>
          </div>

          {/* 2-Column Split: Booking Console (Left) + Live Map (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Booking Console */}
            <div className="lg:col-span-5 flex flex-col rounded-3xl border border-black/8 bg-white shadow-sm overflow-hidden">
              {/* PHASE 1: PLANNING */}
              {liveNotice && ridePhase === 'planning' && (
                <div
                  role="status"
                  className="m-4 mb-0 flex items-start justify-between gap-3 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900"
                >
                  <span>{liveNotice}</span>
                  <button
                    type="button"
                    onClick={() => setLiveNotice(null)}
                    className="shrink-0 text-xs font-bold underline"
                  >
                    {lt.dismiss}
                  </button>
                </div>
              )}

              {ridePhase === 'planning' && (
                <div className="flex flex-1 flex-col justify-between">
                  <div className="p-5 sm:p-6 space-y-5">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-lg font-bold text-[#19191C]">
                        {t.booking.title}
                      </h2>
                      {destination && !isRouteLoading && !routeError && (
                        <span className="text-xs font-semibold text-[#52525B] tabular-nums">
                          {formatDuration(routeDurationMillis, lang)} ·{' '}
                          {formatDistance(routeDistanceMeters, lang)}
                        </span>
                      )}
                    </div>

                    {/* Route Inputs */}
                    <div className="relative space-y-2.5">
                      <AddressSearchInput
                        role="pickup"
                        value={pickup}
                        placeholder={t.booking.pickupPlaceholder}
                        biasCenter={pickup.coords}
                        isPickingOnMap={pickingMode === 'pickup'}
                        onTogglePickOnMap={() =>
                          setPickingMode((m) =>
                            m === 'pickup' ? null : 'pickup'
                          )
                        }
                        onSelect={(pt) => {
                          userEditedPickupRef.current = true;
                          setPickup(pt);
                        }}
                        onUseCurrentLocation={handleLocateMe}
                        isLocating={isLocating}
                        lang={lang}
                      />

                      <AddressSearchInput
                        role="destination"
                        value={destination}
                        placeholder={t.booking.destPlaceholder}
                        biasCenter={pickup.coords}
                        isPickingOnMap={pickingMode === 'destination'}
                        onTogglePickOnMap={() =>
                          setPickingMode((m) =>
                            m === 'destination' ? null : 'destination'
                          )
                        }
                        onSelect={(pt) => setDestination(pt)}
                        onClear={() => setDestination(null)}
                        nearbySuggestions={quickDestinations}
                        lang={lang}
                      />

                      {destination && (
                        <button
                          type="button"
                          onClick={handleSwapEndpoints}
                          title={t.booking.swapTitle}
                          aria-label={t.booking.swapTitle}
                          className="absolute right-16 top-[35px] z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white border border-black/12 text-[#19191C] shadow-sm hover:bg-[#F7F7F8] transition-colors"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5 rotate-90" />
                        </button>
                      )}
                    </div>

                    {/* Quick Kochkor District points */}
                    {!destination && quickDestinations.length > 0 && (
                      <div>
                        <div className="mb-2 text-xs font-medium text-[#76767A]">
                          {t.booking.quickDistrictLabel}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {quickDestinations.slice(0, 5).map((place) => (
                            <button
                              key={place.id}
                              type="button"
                              onClick={() => setDestination(place)}
                              className="rounded-xl border border-black/10 bg-[#F7F7F8] px-3 py-1.5 text-xs font-semibold text-[#19191C] hover:bg-[#FCE000]/45 hover:border-[#19191C]/30 transition-colors"
                            >
                              {place.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Route status / error */}
                    {destination && (isRouteLoading || routeError) && (
                      <div className="text-xs px-1">
                        {isRouteLoading ? (
                          <span className="text-[#76767A]">
                            {t.booking.calculatingRoute}
                          </span>
                        ) : (
                          <div className="flex items-center gap-2 text-red-600">
                            <span>{routeError}</span>
                            <button
                              type="button"
                              onClick={retryRoute}
                              className="underline font-semibold"
                            >
                              {t.booking.retry}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Tariff Grid */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#76767A]">
                          {t.booking.chooseTariff}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPrefs((p) => !p)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                            selectedPrefs.length > 0 || showPrefs
                              ? 'bg-[#19191C] text-white'
                              : 'bg-[#F4F4F6] text-[#19191C] hover:bg-black/10'
                          }`}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          {t.booking.preferencesBtn}
                          {selectedPrefs.length > 0 &&
                            ` (${selectedPrefs.length})`}
                        </button>
                      </div>

                      {showPrefs && (
                        <div className="rounded-2xl border border-black/10 bg-[#F7F7F8] p-3">
                          <div className="flex flex-wrap gap-1.5">
                            {RIDE_PREFERENCES.map((pref) => {
                              const active = selectedPrefs.includes(pref.id);
                              const prefLabel =
                                t.preferences[pref.id] ?? pref.label;
                              return (
                                <button
                                  key={pref.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedPrefs((prev) =>
                                      active
                                        ? prev.filter((id) => id !== pref.id)
                                        : [...prev, pref.id]
                                    )
                                  }
                                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                    active
                                      ? 'bg-[#19191C] text-white'
                                      : 'bg-white text-[#19191C] border border-black/10 hover:bg-black/5'
                                  }`}
                                >
                                  {prefLabel}
                                  {pref.priceDelta > 0 &&
                                    ` +${formatSom(pref.priceDelta, lang)}`}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2.5">
                        {TARIFFS.map((tariff) => {
                          const isSelected = tariff.id === selectedTariffId;
                          const price = tariffPrices[tariff.id];
                          const localizedName = t.tariffs[tariff.id].name;
                          return (
                            <button
                              key={tariff.id}
                              type="button"
                              onClick={() => setSelectedTariffId(tariff.id)}
                              className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition-all min-h-[120px] ${
                                isSelected
                                  ? 'border-[#19191C] bg-[#FFFBEB] ring-1 ring-[#19191C]'
                                  : 'border-black/8 bg-[#F7F7F8] hover:bg-[#EFEFF2]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <TariffVisual
                                  tariff={tariff}
                                  alt={localizedName}
                                  size="small"
                                />
                                <span className="text-xs font-medium text-[#76767A] tabular-nums whitespace-nowrap">
                                  {tariff.etaMins} {t.booking.minUnit}
                                </span>
                              </div>

                              <div className="mt-2">
                                <div className="text-sm font-bold text-[#19191C]">
                                  {localizedName}
                                </div>
                                <div className="mt-0.5 flex items-baseline justify-between gap-1">
                                  <span className="text-base font-extrabold text-[#19191C] tabular-nums">
                                    {destination
                                      ? formatSom(price, lang)
                                      : lang === 'ky'
                                        ? `${price} сомдон`
                                        : `${t.booking.fromPricePrefix} ${formatSom(price, lang)}`}
                                  </span>
                                  {tariff.kind === 'ride' && (
                                    <span className="text-[11px] text-[#76767A]">
                                      {tariff.id === 'together'
                                        ? t.booking.perSeatUnit
                                        : `${tariff.seats} ${t.booking.seatsUnit}`}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Action Area inside Card */}
                  <div className="border-t border-black/8 bg-[#FAFAFB] p-5 sm:p-6 space-y-3">
                    {(
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[#76767A]">
                          {lt.contactTitle}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={passengerName}
                            onChange={(e) => setPassengerName(e.target.value.slice(0, 80))}
                            placeholder={lt.namePlaceholder}
                            aria-label={lt.namePlaceholder}
                            autoComplete="name"
                            className="h-11 rounded-xl border border-black/10 bg-white px-3.5 text-sm text-[#19191C] focus:border-[#19191C] focus:outline-none"
                          />
                          <input
                            type="tel"
                            inputMode="tel"
                            value={passengerPhone}
                            onChange={(e) => setPassengerPhone(e.target.value.slice(0, 20))}
                            placeholder={lt.phonePlaceholder}
                            aria-label={lt.phonePlaceholder}
                            autoComplete="tel"
                            className="h-11 rounded-xl border border-black/10 bg-white px-3.5 text-sm text-[#19191C] focus:border-[#19191C] focus:outline-none"
                          />
                        </div>
                        <input
                          type="text"
                          value={driverComment}
                          onChange={(e) => setDriverComment(e.target.value.slice(0, 300))}
                          placeholder={commentPlaceholder}
                          aria-label={commentPlaceholder}
                          className="h-11 w-full rounded-xl border border-black/10 bg-white px-3.5 text-sm text-[#19191C] focus:border-[#19191C] focus:outline-none"
                        />
                        {isLive && live.errorCode && (
                          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                            {lt.errors[live.errorCode] ?? lt.genericError}
                          </p>
                        )}
                        {whatsappError && (
                          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                            {whatsappError}
                          </p>
                        )}
                      </div>
                    )}

                    {/* 20% службе / 80% водителю */}
                    <div className="rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-xs text-[#52525B]">
                      <div className="mb-1 font-semibold text-[#19191C]">{lt.splitTitle}</div>
                      <div className="flex justify-between tabular-nums">
                        <span>{lt.splitOrg}</span>
                        <span className="font-semibold text-[#19191C]">{formatSom(fareSplit.org, lang)}</span>
                      </div>
                      <div className="flex justify-between tabular-nums">
                        <span>{lt.splitDriver}</span>
                        <span className="font-semibold text-[#19191C]">{formatSom(fareSplit.driver, lang)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsPaymentOpen(true)}
                      className="flex w-full items-center justify-between rounded-xl bg-white border border-black/10 px-3.5 py-2.5 text-left hover:bg-[#F4F4F6] transition-colors min-h-[46px]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {paymentSelection.type === 'cash' ? (
                          <Banknote className="h-4 w-4 shrink-0 text-[#19191C]" />
                        ) : paymentSelection.type === 'qr' ? (
                          <QrCode className="h-4 w-4 shrink-0 text-[#19191C]" />
                        ) : (
                          <CreditCard className="h-4 w-4 shrink-0 text-[#19191C]" />
                        )}
                        <span className="truncate text-sm font-semibold text-[#19191C]">
                          {paymentSummary}
                        </span>
                      </div>
                      <span className="flex items-center gap-1 text-xs font-semibold text-[#76767A] shrink-0">
                        {t.booking.changePayment}
                        <ChevronRight className="h-4 w-4" />
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={
                        !destination ||
                        isRouteLoading ||
                        (isLive && live.isSubmitting) ||
                        passengerName.trim().length < 1 ||
                        passengerPhone.replace(/\D/g, '').length < 9
                      }
                      onClick={handleOrderTaxi}
                      className={`w-full rounded-2xl py-3.5 px-4 text-base font-extrabold active:scale-[0.99] disabled:bg-[#E5E5E8] disabled:text-[#8E8E93] transition-all min-h-[52px] ${
                        isLive
                          ? 'bg-[#FCE000] text-[#19191C] hover:bg-[#F2D600]'
                          : 'bg-[#25D366] text-white hover:bg-[#1EBE5A]'
                      }`}
                    >
                      {!destination
                        ? t.booking.enterDestinationBtn
                        : live.isSubmitting
                          ? lt.sending
                          : isRouteLoading
                          ? t.booking.calculatingBtn
                          : isLive
                          ? `${t.booking.orderBtnPrefix} ${selectedTariffName} · ${formatSom(activePrice, lang)}`
                          : `${lt.whatsappBtn} · ${formatSom(activePrice, lang)}`}
                    </button>
                    {isLive ? (
                      destination && (
                        <button
                          type="button"
                          onClick={handleOrderWhatsapp}
                          className="flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-[#128C7E] hover:underline min-h-[36px]"
                        >
                          <MessageCircle className="h-4 w-4" />
                          {lt.orWhatsapp}
                        </button>
                      )
                    ) : (
                      <p className="text-center text-xs text-[#76767A]">{lt.whatsappHint}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Заявка отправлена диспетчеру в WhatsApp (режим без базы) */}
              {ridePhase === 'sent' && (
                <div className="flex flex-1 flex-col justify-between p-6 space-y-6">
                  <div className="space-y-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white">
                        <MessageCircle className="h-6 w-6" />
                      </div>
                      <div>
                        <h2 className="font-display text-xl font-extrabold text-[#19191C]">
                          {lt.sentTitle}
                        </h2>
                        <p className="mt-1 text-sm text-[#52525B]">{lt.sentText}</p>
                      </div>
                    </div>
                    <div className="rounded-2xl bg-[#F7F7F8] p-4 space-y-2.5 text-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#FCE000] ring-2 ring-[#19191C] shrink-0" />
                        <span className="truncate font-medium text-[#19191C]">{pickup.label}</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#19191C] shrink-0" />
                        <span className="truncate font-medium text-[#19191C]">{destination?.label}</span>
                      </div>
                      <div className="border-t border-black/8 pt-2.5 text-[#52525B]">
                        {selectedTariffName} · {formatSom(activePrice, lang)} · {paymentSummary}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {lastWhatsappUrl && (
                      <a
                        href={lastWhatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] py-3.5 text-sm font-bold text-white hover:bg-[#1EBE5A] transition-colors min-h-[48px]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        {lt.resendBtn}
                      </a>
                    )}
                    {DISPATCH_PHONE && (
                      <a
                        href={`tel:${DISPATCH_PHONE.replace(/[^\d+]/g, '')}`}
                        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-black/12 bg-white py-3.5 text-sm font-bold text-[#19191C] hover:bg-[#F7F7F8] transition-colors min-h-[48px]"
                      >
                        <Phone className="h-4 w-4" />
                        {lt.callBtn} · {DISPATCH_PHONE}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleNewWhatsappOrder}
                      className="w-full rounded-2xl py-3 text-sm font-semibold text-[#76767A] hover:text-[#19191C] transition-colors min-h-[44px]"
                    >
                      {lt.newOrderBtn}
                    </button>
                  </div>
                </div>
              )}

              {/* PHASE 2: SEARCHING */}
              {ridePhase === 'searching' && (
                <div className="flex flex-1 flex-col justify-between p-6 space-y-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="font-display text-xl font-extrabold text-[#19191C]">
                          {t.searching.title}
                        </h2>
                        <p className="mt-1 text-sm text-[#76767A]">
                          {t.searching.tariffLabel} {selectedTariffName} ·{' '}
                          {formatSom(activePrice, lang)} · {paymentSummary}
                        </p>
                      </div>
                      <div className="h-10 w-10 rounded-full border-4 border-[#FCE000] border-t-[#19191C] animate-spin shrink-0" />
                    </div>

                    {isLive && (
                      <p className="text-sm text-[#76767A]">{lt.searchingHint}</p>
                    )}

                    <div className="rounded-2xl bg-[#F7F7F8] p-4 space-y-2.5 text-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#FCE000] ring-2 ring-[#19191C] shrink-0" />
                        <span className="truncate font-medium text-[#19191C]">
                          {pickup.label}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#19191C] shrink-0" />
                        <span className="truncate font-medium text-[#19191C]">
                          {destination?.label}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCancelRide}
                    className="w-full rounded-2xl border border-black/12 bg-white py-3.5 text-sm font-bold text-[#19191C] hover:bg-[#F7F7F8] transition-colors min-h-[48px]"
                  >
                    {t.searching.cancelBtn}
                  </button>
                </div>
              )}

              {/* PHASE 3 & 4: APPROACHING / ARRIVED */}
              {(ridePhase === 'approaching' || ridePhase === 'arrived') &&
                driverInfo && (
                  <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h2 className="font-display text-xl font-extrabold text-[#19191C]">
                            {ridePhase === 'arrived'
                              ? t.approaching.arrivedTitle
                              : `${t.approaching.arrivingPrefix} ${remainingApproachMins} ${t.booking.minUnit}`}
                          </h2>
                          <p className="mt-1 text-sm text-[#76767A] tabular-nums">
                            {ridePhase === 'arrived'
                              ? t.approaching.arrivedHint
                              : `${t.approaching.distancePrefix} ${formatDistance(remainingApproachMeters, lang)} · ${driverInfo.carColor} ${driverInfo.carModel}`}
                          </p>
                        </div>

                        <div className="rounded-xl border border-black/15 bg-[#F7F7F8] px-2.5 py-1.5 font-mono-plate text-xs font-bold text-[#19191C] shrink-0">
                          {driverInfo.plateNumber}
                        </div>
                      </div>

                      {ridePhase === 'approaching' && (
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#F0F0F3]">
                          <div
                            className="h-full rounded-full bg-[#FCE000] transition-all duration-150"
                            style={{
                              width: `${Math.round(approachProgress * 100)}%`,
                            }}
                          />
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-3 rounded-2xl border border-black/8 bg-[#F7F7F8] p-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={driverInfo.avatarUrl}
                            alt={driverInfo.name}
                            referrerPolicy="no-referrer"
                            className="h-12 w-12 rounded-full object-cover bg-white shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-[#19191C]">
                              {driverInfo.name}
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-[#76767A] tabular-nums">
                              <Star className="h-3.5 w-3.5 fill-[#FCE000] text-[#FCE000]" />
                              <span className="font-semibold text-[#19191C]">
                                {driverInfo.rating}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {driverInfo.tripsCount}{' '}
                                {t.approaching.tripsCountUnit}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isLive ? (
                            <a
                              href={`tel:${driverInfo.phone}`}
                              aria-label={t.approaching.callDriverAria}
                              title={lt.callDriver}
                              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FCE000] text-[#19191C] hover:bg-[#F2D600] transition-colors"
                            >
                              <Phone className="h-5 w-5" />
                            </a>
                          ) : (
                          <>
                          <button
                            type="button"
                            onClick={() => setIsChatOpen(true)}
                            aria-label={t.approaching.chatDriverAria}
                            className="flex h-11 w-11 items-center justify-center rounded-xl bg-white border border-black/10 text-[#19191C] hover:bg-[#FCE000] transition-colors"
                          >
                            <MessageSquare className="h-5 w-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowDriverPhone((prev) => !prev)}
                            aria-label={t.approaching.callDriverAria}
                            className="flex h-11 w-11 items-center justify-center rounded-xl bg-white border border-black/10 text-[#19191C] hover:bg-[#FCE000] transition-colors"
                          >
                            <Phone className="h-5 w-5" />
                          </button>
                          </>
                          )}
                        </div>
                      </div>

                      {showDriverPhone && (
                        <div className="flex items-center justify-between rounded-xl bg-[#19191C] px-3.5 py-2.5 text-xs font-medium text-white">
                          <span className="tabular-nums">
                            {t.approaching.driverPhonePrefix} {driverInfo.phone}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowDriverPhone(false)}
                            aria-label={t.approaching.hidePhoneAria}
                            className="text-white/70 hover:text-white"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={isLive}
                        onClick={() => setIsPaymentOpen(true)}
                        className="flex w-full items-center justify-between rounded-xl border border-black/8 px-3.5 py-2.5 text-xs font-semibold text-[#19191C] hover:bg-[#F7F7F8] disabled:hover:bg-transparent transition-colors min-h-[44px]"
                      >
                        <span>
                          {t.approaching.paymentPrefix} {paymentSummary} ·{' '}
                          {formatSom(activePrice, lang)}
                        </span>
                        {!isLive && (
                          <span className="text-[#76767A]">
                            {t.booking.changePayment}
                          </span>
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {isLive ? (
                        <div className="flex items-center justify-center rounded-2xl bg-[#F4F4F6] px-3 py-2 text-center text-xs font-semibold text-[#19191C] min-h-[48px]">
                          {ridePhase === 'approaching' ? lt.waitingDriverMove : lt.driverWillStart}
                        </div>
                      ) : ridePhase === 'approaching' ? (
                        <button
                          type="button"
                          onClick={() => setFastMode((f) => !f)}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl py-3 px-3 text-xs font-bold transition-colors min-h-[48px] ${
                            fastMode
                              ? 'bg-[#19191C] text-[#FCE000]'
                              : 'bg-[#F4F4F6] text-[#19191C] hover:bg-black/10'
                          }`}
                        >
                          <FastForward className="h-4 w-4" />
                          {fastMode ? t.approaching.spedUp : t.approaching.speedUp}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStartTrip}
                          className="rounded-2xl bg-[#FCE000] py-3 px-3 text-sm font-extrabold text-[#19191C] hover:bg-[#F2D600] transition-colors min-h-[48px]"
                        >
                          {t.approaching.boardCarBtn}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleCancelRide}
                        className="rounded-2xl border border-black/12 bg-white py-3 px-3 text-xs font-bold text-[#19191C] hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors min-h-[48px]"
                      >
                        {t.approaching.cancelOrderBtn}
                      </button>
                    </div>
                  </div>
                )}

              {/* PHASE 5: IN PROGRESS */}
              {ridePhase === 'in_progress' && driverInfo && (
                <div className="flex flex-1 flex-col justify-between p-6 space-y-5">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-xl font-extrabold text-[#19191C]">
                          {t.inProgress.titlePrefix} · {remainingTripMins}{' '}
                          {t.booking.minUnit}
                        </h2>
                        <p className="mt-1 text-sm text-[#76767A] tabular-nums">
                          {t.inProgress.remainingPrefix}{' '}
                          {formatDistance(remainingTripMeters, lang)}{' '}
                          {t.inProgress.toPrefix} {destination?.label}
                        </p>
                      </div>
                      {!isLive && (
                      <button
                        type="button"
                        onClick={() => setFastMode((f) => !f)}
                        className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-bold shrink-0 transition-colors ${
                          fastMode
                            ? 'bg-[#19191C] text-[#FCE000]'
                            : 'bg-[#F4F4F6] text-[#19191C] hover:bg-black/10'
                        }`}
                      >
                        <FastForward className="h-3.5 w-3.5" />
                        {fastMode ? 'x3' : t.inProgress.accelerate}
                      </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F0F0F3]">
                        <div
                          className="h-full rounded-full bg-[#19191C] transition-all duration-150"
                          style={{width: `${Math.round(tripProgress * 100)}%`}}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] font-medium text-[#76767A] tabular-nums">
                        <span>{pickup.label}</span>
                        <span>{Math.round(tripProgress * 100)}%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-2xl bg-[#F7F7F8] p-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={driverInfo.avatarUrl}
                          alt={driverInfo.name}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-[#19191C]">
                            {driverInfo.carColor} {driverInfo.carModel}
                          </div>
                          <div className="text-xs text-[#76767A] font-mono-plate">
                            {driverInfo.plateNumber} · {selectedTariffName}
                          </div>
                        </div>
                      </div>
                      {isLive ? (
                        <a
                          href={`tel:${driverInfo.phone}`}
                          aria-label={t.approaching.callDriverAria}
                          className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-black/10 text-[#19191C] hover:bg-[#FCE000]"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      ) : (
                      <button
                        type="button"
                        onClick={() => setIsChatOpen(true)}
                        aria-label={t.approaching.chatDriverAria}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-white border border-black/10 text-[#19191C] hover:bg-[#FCE000]"
                      >
                        <MessageSquare className="h-4 w-4" />
                      </button>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleShareTrip()}
                    aria-live="polite"
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#F4F4F6] px-3.5 py-2.5 text-sm font-semibold text-[#19191C] hover:bg-[#FCE000] transition-colors min-h-[44px]"
                  >
                    <Share2 className="h-4 w-4" />
                    {shareStatus === 'copied'
                      ? t.inProgress.shareCopied
                      : shareStatus === 'failed'
                        ? t.inProgress.shareFailed
                        : t.inProgress.shareBtn}
                  </button>

                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-black/8 px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#19191C]">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      <span>{paymentSummary}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsPaymentOpen(true)}
                      className="text-xs font-bold text-[#19191C] underline"
                    >
                      {formatSom(activePrice, lang)} ·{' '}
                      {t.inProgress.changeShort}
                    </button>
                  </div>
                </div>
              )}

              {/* PHASE 6: COMPLETED */}
              {ridePhase === 'completed' && driverInfo && (
                <div className="flex flex-1 flex-col justify-between p-6 space-y-4">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold">
                          <CheckCircle2 className="h-4 w-4" />
                          {t.completed.title}
                        </div>
                        <h2 className="mt-1 font-display text-2xl font-extrabold text-[#19191C] tabular-nums">
                          {formatSom(activePrice + tipAmount, lang)}
                        </h2>
                      </div>

                      <div className="text-right text-xs text-[#76767A] tabular-nums">
                        <div>
                          {formatDistance(routeDistanceMeters || 1200, lang)}
                        </div>
                        <div>
                          {formatDuration(routeDurationMillis || 360000, lang)}
                        </div>
                      </div>
                    </div>

                    {paymentSelection.type === 'cash' ? (
                      <div className="rounded-2xl border border-[#19191C]/20 bg-[#FFFBEB] p-3.5 space-y-2.5">
                        <div className="flex items-center gap-2.5">
                          <Banknote className="h-5 w-5 text-[#19191C] shrink-0" />
                          <div>
                            <div className="text-sm font-bold text-[#19191C]">
                              {t.completed.cashTitle}
                            </div>
                            <div className="text-xs text-[#76767A]">
                              {paymentSummary} · {t.completed.cashDuePrefix}{' '}
                              <strong className="text-[#19191C]">
                                {formatSom(activePrice + tipAmount, lang)}
                              </strong>
                            </div>
                          </div>
                        </div>
                        {!cashConfirmed ? (
                          <button
                            type="button"
                            onClick={() => setCashConfirmed(true)}
                            className="w-full rounded-xl bg-[#19191C] py-2.5 text-xs font-bold text-white hover:bg-black transition-colors min-h-[40px]"
                          >
                            {t.completed.confirmCashBtn}
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" />
                            {t.completed.cashConfirmed}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5">
                        <div className="flex items-center gap-2.5">
                          {paymentSelection.type === 'qr' ? (
                            <QrCode className="h-5 w-5 text-emerald-700 shrink-0" />
                          ) : (
                            <CreditCard className="h-5 w-5 text-emerald-700 shrink-0" />
                          )}
                          <div>
                            <div className="text-sm font-bold text-emerald-950">
                              {t.completed.cashlessDone}
                            </div>
                            <div className="text-xs text-emerald-800">
                              {paymentSummary}
                            </div>
                          </div>
                        </div>
                        <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#19191C]">
                          {t.completed.rateTripPrefix}{' '}
                          {driverInfo.name.split(' ')[0]}
                        </span>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setRatingGiven(star)}
                              aria-label={`${t.completed.starAriaPrefix} ${star}`}
                              className="p-1"
                            >
                              <Star
                                className={`h-6 w-6 transition-colors ${
                                  star <= ratingGiven
                                    ? 'fill-[#FCE000] text-[#FCE000]'
                                    : 'text-black/15'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {t.ratingTags.map((tag) => {
                          const active = selectedTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setSelectedTags((prev) =>
                                  active
                                    ? prev.filter((item) => item !== tag)
                                    : [...prev, tag]
                                )
                              }
                              className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                                active
                                  ? 'bg-[#19191C] text-white'
                                  : 'bg-[#F4F4F6] text-[#19191C] hover:bg-black/10'
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[#76767A]">
                        {t.completed.tipTitle}
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {[0, 20, 50, 100].map((amount) => (
                          <button
                            key={amount}
                            type="button"
                            onClick={() => setTipAmount(amount)}
                            className={`rounded-xl py-2.5 text-xs font-bold tabular-nums transition-colors min-h-[42px] ${
                              tipAmount === amount
                                ? 'bg-[#19191C] text-white'
                                : 'bg-[#F4F4F6] text-[#19191C] hover:bg-black/10'
                            }`}
                          >
                            {amount === 0
                              ? t.completed.noTip
                              : `+${formatSom(amount, lang)}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={paymentSelection.type === 'cash' && !cashConfirmed}
                    onClick={handleFinishAndSave}
                    className="w-full rounded-2xl bg-[#FCE000] py-3.5 text-base font-extrabold text-[#19191C] hover:bg-[#F2D600] disabled:opacity-50 transition-all min-h-[52px]"
                  >
                    {t.completed.doneBtn}
                  </button>
                </div>
              )}
            </div>

            {/* Right Interactive Google Map */}
            <div className="lg:col-span-7 h-[430px] sm:h-[500px] lg:h-auto lg:min-h-[640px] rounded-3xl overflow-hidden border border-black/8 shadow-sm bg-[#E5E7EB]">
              <TaxiMap
                pickup={pickup}
                destination={destination}
                routePath={mainRoute?.path ?? []}
                routeViewport={mainRoute?.viewport}
                routeDistanceMeters={routeDistanceMeters}
                routeDurationMillis={routeDurationMillis}
                districtViewport={districtViewport}
                quickDestinations={quickDestinations}
                approachPath={approachRoute?.path ?? []}
                ridePhase={ridePhase}
                driverPosition={driverPosition}
                driverHeading={driverHeading}
                driverInfo={driverInfo}
                nearbyCars={NO_NEARBY_CARS}
                pickingMode={pickingMode}
                followDriver={followDriver}
                onToggleFollowDriver={() => setFollowDriver((f) => !f)}
                onRequestPickMode={(mode) => setPickingMode(mode)}
                onSelectQuickDestination={(place) => setDestination(place)}
                onMapPickLocation={(point) => {
                  if (pickingMode === 'pickup') {
                    userEditedPickupRef.current = true;
                    setPickup(point);
                  } else if (pickingMode === 'destination') {
                    setDestination(point);
                  }
                  setPickingMode(null);
                }}
                onLocateMe={handleLocateMe}
                isLocating={isLocating}
                lang={lang}
              />
            </div>
          </div>

          {/* 4-Column Service Highlights Strip directly below Hero Split */}
          <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {t.highlights.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-black/8 bg-white px-5 py-4"
              >
                <div className="font-display text-2xl font-extrabold text-[#19191C] tabular-nums">
                  {item.title}
                </div>
                <div className="mt-1 text-xs sm:text-sm text-[#76767A]">
                  {item.subtitle}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION 2: TARIFFS & FLEET */}
        <section
          id="tariffs"
          className="border-t border-black/8 bg-white py-14 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#19191C] text-balance">
                {t.tariffsSection.title}
              </h2>
              <p className="mt-2 text-base text-[#52525B]">
                {t.tariffsSection.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {TARIFFS.map((tariff) => {
                const localized = t.tariffs[tariff.id];
                return (
                  <div
                    key={tariff.id}
                    className="flex flex-col justify-between rounded-3xl border border-black/8 bg-[#F7F7F8] p-5 transition-colors hover:border-black/20"
                  >
                    <div>
                      <div className="mb-4 overflow-hidden rounded-2xl bg-white p-2">
                        <TariffVisual
                          tariff={tariff}
                          alt={localized.name}
                          size="large"
                        />
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-xl font-bold text-[#19191C]">
                          {localized.name}
                        </h3>
                        <span className="text-sm font-extrabold text-[#19191C] tabular-nums whitespace-nowrap">
                          {lang === 'ky'
                            ? `${tariff.minFare} сомдон`
                            : `${t.tariffsSection.fromPrefix} ${formatSom(tariff.minFare, lang)}`}
                        </span>
                      </div>

                      <p className="mt-1.5 text-sm text-[#52525B]">
                        {localized.subtitle}
                      </p>

                      <dl className="mt-4 space-y-1.5 border-t border-black/8 pt-3 text-xs text-[#52525B] tabular-nums">
                        <div className="flex justify-between">
                          <dt>{t.tariffsSection.baseLabel}</dt>
                          <dd className="font-semibold text-[#19191C]">
                            {formatSom(tariff.baseFare, lang)}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt>{t.tariffsSection.perKmLabel}</dt>
                          <dd className="font-semibold text-[#19191C]">
                            {tariff.perKm} {t.tariffsSection.perKmUnit}
                          </dd>
                        </div>
                        <div className="flex justify-between">
                          <dt>{t.tariffsSection.perMinLabel}</dt>
                          <dd className="font-semibold text-[#19191C]">
                            {tariff.perMin} {t.tariffsSection.perMinUnit}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-3 text-xs text-[#76767A]">
                        {localized.carModels.join(' · ')}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTariffId(tariff.id);
                        setRidePhase('planning');
                        scrollToBooking();
                      }}
                      className="mt-5 w-full rounded-xl bg-white border border-black/12 py-2.5 px-4 text-sm font-bold text-[#19191C] hover:bg-[#FCE000] hover:border-[#19191C]/20 transition-colors min-h-[44px]"
                    >
                      {t.tariffsSection.choosePrefix} {localized.name}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 3: KOCHKOR ROUTES & HOW IT WORKS (Asymmetric Bento Grid) */}
        <section
          id="routes"
          className="border-t border-black/8 bg-[#F7F7F8] py-14 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left 7 cols: Interactive Settlements of Kochkor District */}
              <div className="lg:col-span-7 rounded-3xl border border-black/8 bg-white p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#19191C] text-balance">
                    {t.routesSection.title}
                  </h2>
                  <p className="mt-2 text-sm sm:text-base text-[#52525B] max-w-xl">
                    {t.routesSection.subtitle}
                  </p>

                  {quickDestinations.length > 0 ? (
                    <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {quickDestinations.map((place) => (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() => {
                            setDestination(place);
                            setRidePhase('planning');
                            scrollToBooking();
                          }}
                          className="group flex items-center justify-between gap-3 rounded-2xl border border-black/8 bg-[#F7F7F8] p-4 text-left hover:bg-[#FFFBEB] hover:border-[#19191C]/30 transition-colors min-h-[68px]"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#19191C]" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-bold text-[#19191C]">
                                {place.label}
                              </div>
                              <div className="truncate text-xs text-[#76767A]">
                                {place.address}
                              </div>
                            </div>
                          </div>
                          <ArrowUpRight className="h-4 w-4 shrink-0 text-[#76767A] group-hover:text-[#19191C]" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-6 rounded-2xl border border-black/8 bg-[#F7F7F8] p-5 text-sm text-[#76767A]">
                      {t.routesSection.loading}
                    </div>
                  )}
                </div>
              </div>

              {/* Right 5 cols: Editorial Numbered Workflow */}
              <div className="lg:col-span-5 rounded-3xl border border-black/8 bg-[#19191C] text-white p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-extrabold tracking-tight text-balance">
                    {t.routesSection.stepsTitle}
                  </h2>

                  <ol className="mt-6 divide-y divide-white/12">
                    {t.routesSection.steps.map((step) => (
                      <li key={step.stepLabel} className="py-4 first:pt-0 last:pb-0">
                        <div className="text-xs font-semibold text-[#FCE000]">
                          {step.stepLabel}
                        </div>
                        <div className="mt-1 text-base font-bold">
                          {step.title}
                        </div>
                        <p className="mt-1 text-sm text-white/70">{step.body}</p>
                      </li>
                    ))}
                  </ol>
                </div>

                <button
                  type="button"
                  onClick={scrollToBooking}
                  className="mt-6 w-full rounded-2xl bg-[#FCE000] py-3.5 px-4 text-sm font-extrabold text-[#19191C] hover:bg-[#F2D600] transition-colors min-h-[48px]"
                >
                  {t.routesSection.ctaBtn}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: PAYMENTS (CASH & CASHLESS) */}
        <section
          id="payments"
          className="border-t border-black/8 bg-white py-14 lg:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#19191C] text-balance">
                {t.paymentsSection.title}
              </h2>
              <p className="mt-2 text-base text-[#52525B]">
                {t.paymentsSection.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-3xl border border-black/8 bg-[#F7F7F8] p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCE000] text-[#19191C]">
                    <Banknote className="h-6 w-6" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#19191C]">
                    {t.paymentsSection.cashTitle}
                  </h3>
                  <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
                    {t.paymentsSection.cashDesc}
                  </p>
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentSelection({type: 'cash', cashChange: 'exact'});
                      setIsPaymentOpen(true);
                    }}
                    className="rounded-xl bg-white border border-black/12 px-4 py-2.5 text-sm font-bold text-[#19191C] hover:bg-[#FCE000] transition-colors min-h-[44px]"
                  >
                    {t.paymentsSection.cashBtn}
                  </button>
                </div>
              </div>

              <div className="rounded-3xl border border-black/8 bg-[#F7F7F8] p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#19191C] text-[#FCE000]">
                    <CreditCard className="h-6 w-6" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-[#19191C]">
                    {t.paymentsSection.cardTitle}
                  </h3>
                  <p className="mt-2 text-sm text-[#52525B] leading-relaxed">
                    {t.paymentsSection.cardDesc}
                  </p>
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => setIsPaymentOpen(true)}
                    className="rounded-xl bg-[#19191C] px-4 py-2.5 text-sm font-bold text-white hover:bg-black transition-colors min-h-[44px]"
                  >
                    {t.paymentsSection.cardBtn}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Website Footer */}
      <footer className="border-t border-black/8 bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-start sm:items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div>
            <div className="font-display text-lg font-extrabold text-[#19191C]">
              {t.brandName}
            </div>
            <div className="mt-0.5 text-xs text-[#76767A]">
              {t.footer.subtitle}
            </div>
            {DISPATCH_PHONE && (
              <div className="mt-2 flex flex-wrap gap-3 text-sm font-semibold text-[#19191C]">
                <a href={`tel:${DISPATCH_PHONE.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 hover:underline">
                  <Phone className="h-4 w-4" />
                  {DISPATCH_PHONE}
                </a>
                <a href={`https://wa.me/${DISPATCH_WHATSAPP}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[#128C7E] hover:underline">
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp
                </a>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#52525B]">
            <a href="#booking" className="hover:text-[#19191C]">
              {t.footer.booking}
            </a>
            <a href="#tariffs" className="hover:text-[#19191C]">
              {t.footer.tariffs}
            </a>
            <a href="#routes" className="hover:text-[#19191C]">
              {t.footer.routes}
            </a>
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="hover:text-[#19191C]"
            >
              {t.footer.history}
            </button>
            {CHAT_ENABLED && (
              <button
                type="button"
                onClick={() => setIsSupportOpen(true)}
                className="hover:text-[#19191C]"
              >
                {t.footer.chatbot}
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Modals & Drawers */}
      <PaymentModal
        isOpen={isPaymentOpen}
        onClose={() => setIsPaymentOpen(false)}
        selection={paymentSelection}
        onSelect={setPaymentSelection}
        savedCards={savedCards}
        onAddCard={(card) => setSavedCards((prev) => [...prev, card])}
        onDeleteCard={(cardId) => {
          setSavedCards((prev) => {
            const next = prev.filter((c) => c.id !== cardId);
            if (
              paymentSelection.type === 'card' &&
              paymentSelection.cardId === cardId &&
              next.length > 0
            ) {
              setPaymentSelection({type: 'card', cardId: next[0].id});
            }
            return next;
          });
        }}
        lang={lang}
        hideCards
        cardsUnavailableNote={lt.cardsUnavailable}
      />

      <DriverChatModal
        isOpen={isChatOpen}
        onClose={() => setIsChatOpen(false)}
        driver={driverInfo}
        messages={chatMessages}
        onSendMessage={handleSendChat}
        lang={lang}
      />

      <RideHistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        rides={rideHistory}
        onRepeatRide={handleRepeatRide}
        onDeleteRide={handleDeleteRide}
        onClearHistory={handleClearHistory}
        lang={lang}
      />

      {CHAT_ENABLED && (
      <SupportChatbot
        isOpen={isSupportOpen}
        onOpenChange={setIsSupportOpen}
        language={lang}
        onLanguageChange={setLang}
        tripContext={{
          pickupLabel: pickup.label,
          destinationLabel: destination?.label ?? null,
          tariffName: selectedTariffName,
          estimatedPriceSom: activePrice,
          paymentSummary,
          ridePhase,
        }}
      />
      )}
    </div>
  );
}

export default function App() {
  return (
    <APIProvider
      apiKey={API_KEY}
      language="ru"
      region="KG"
      libraries={['places', 'routes', 'marker', 'geocoding']}
    >
      <TaxiWebsiteContent />
    </APIProvider>
  );
}
