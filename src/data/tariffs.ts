import economyImg from '../assets/images/tariff_economy_1797081069542.jpg';
import comfortImg from '../assets/images/tariff_comfort_1797081070738.jpg';
import comfortPlusImg from '../assets/images/tariff_comfort_plus_1797081070067.jpg';
import driverAvatarImg from '../assets/images/driver_avatar_1797081070572.jpg';
import {Language, TRANSLATIONS} from '../i18n/translations';
import {
  DriverInfo,
  LatLngPoint,
  RidePreference,
  SavedCard,
  Tariff,
  TariffId,
} from '../types/taxi';

export const DEFAULT_CENTER: LatLngPoint = {
  lat: 42.2136,
  lng: 75.7544,
};

export const TARIFFS: Tariff[] = [
  {
    id: 'economy',
    name: 'Эконом',
    subtitle: 'Быстрая подача по Кочкорскому району',
    baseFare: 70,
    perKm: 18,
    perMin: 2,
    minFare: 90,
    etaMins: 3,
    seats: 4,
    kind: 'ride',
    imageUrl: economyImg,
    carModels: ['Белый Honda Fit', 'Серебристый Toyota Passo', 'Белый Daewoo Nexia'],
    accentColor: '#FCE000',
  },
  {
    id: 'together',
    name: 'Вместе',
    subtitle: 'Попутная поездка с другими пассажирами — цена за одно место',
    baseFare: 40,
    perKm: 9,
    perMin: 1,
    minFare: 50,
    etaMins: 10,
    seats: 1,
    kind: 'ride',
    carModels: ['Попутный автомобиль'],
    accentColor: '#16A34A',
  },
  {
    id: 'comfort',
    name: 'Комфорт',
    subtitle: 'Просторный салон для поездок между сёлами',
    baseFare: 100,
    perKm: 24,
    perMin: 3,
    minFare: 130,
    etaMins: 4,
    seats: 4,
    kind: 'ride',
    imageUrl: comfortImg,
    carModels: ['Белый Toyota Camry', 'Серый Hyundai Sonata', 'Белый Kia K5'],
    accentColor: '#19191C',
  },
  {
    id: 'comfort_plus',
    name: 'Комфорт+',
    subtitle: 'Тихий ход, зарядка и комфорт на трассе',
    baseFare: 140,
    perKm: 30,
    perMin: 4,
    minFare: 180,
    etaMins: 5,
    seats: 4,
    kind: 'ride',
    imageUrl: comfortPlusImg,
    carModels: ['Серебристый Toyota Camry 70', 'Серый Lexus ES', 'Тёмно-серый Kia Sportage'],
    accentColor: '#374151',
  },
  {
    id: 'cargo',
    name: 'Грузотакси',
    subtitle: 'Портер, Газель — переезд, стройматериалы, мебель',
    baseFare: 300,
    perKm: 35,
    perMin: 5,
    minFare: 400,
    etaMins: 15,
    seats: 2,
    kind: 'cargo',
    carModels: ['Hyundai Porter', 'ГАЗель', 'Kia Bongo'],
    accentColor: '#B45309',
  },
  {
    id: 'food',
    name: 'Доставка еды',
    subtitle: 'Из кафе и магазинов Кочкора до вашей двери',
    baseFare: 80,
    perKm: 15,
    perMin: 0,
    minFare: 100,
    etaMins: 30,
    seats: 0,
    kind: 'delivery',
    carModels: ['Курьер на легковом авто'],
    accentColor: '#DC2626',
  },
];

export const RIDE_PREFERENCES: RidePreference[] = [
  {id: 'child_seat', label: 'Детское кресло (9–36 кг)', priceDelta: 80},
  {id: 'pet', label: 'Перевозка питомца', priceDelta: 50},
  {id: 'ac', label: 'Кондиционер', priceDelta: 0},
  {id: 'silent', label: 'Молчаливый водитель', priceDelta: 0},
  {id: 'trunk', label: 'Пустой багажник', priceDelta: 0},
];

export const DEFAULT_SAVED_CARDS: SavedCard[] = [
  {
    id: 'card_elkart_4242',
    brand: 'Элкарт',
    last4: '4242',
    expiry: '08/28',
  },
  {
    id: 'card_visa_8819',
    brand: 'Visa',
    last4: '8819',
    expiry: '11/27',
  },
];

const DRIVER_NAMES = [
  'Азамат Токтосунов',
  'Нурбек Жумабаев',
  'Бакыт Асанов',
  'Эрмек Садыков',
];

const PLATES = ['04 KG 774 AMR', '04 KG 209 EKH', '04 KG 512 OUT', '01 KG 831 MCB'];

export function createDriverForTariff(
  tariffId: TariffId,
  lang: Language = 'ru'
): DriverInfo {
  const tariff = TARIFFS.find((t) => t.id === tariffId) ?? TARIFFS[0];
  const localizedCars = TRANSLATIONS[lang].tariffs[tariff.id].carModels;
  const idx = Math.floor(Math.random() * DRIVER_NAMES.length);
  const carFull = localizedCars[idx % localizedCars.length];
  const spaceIdx = carFull.indexOf(' ');
  const carColor = spaceIdx > 0 ? carFull.slice(0, spaceIdx) : '';
  const carModel = spaceIdx > 0 ? carFull.slice(spaceIdx + 1) : carFull;

  return {
    name: DRIVER_NAMES[idx],
    rating: (4.92 + (idx % 4) * 0.02).toFixed(2),
    tripsCount: 980 + idx * 245,
    carModel,
    carColor,
    plateNumber: PLATES[idx % PLATES.length],
    avatarUrl: driverAvatarImg,
    phone: '+996 (700) 555-148',
  };
}

export function calculateTariffPrice(
  tariff: Tariff,
  distanceMeters: number,
  durationMillis: number,
  selectedPreferenceIds: string[]
): number {
  const km = Math.max(0.5, distanceMeters / 1000);
  const mins = Math.max(2, durationMillis / 60000);
  const raw = Math.round(
    (tariff.baseFare + km * tariff.perKm + mins * tariff.perMin) / 5
  ) * 5;
  const baseTotal = Math.max(tariff.minFare, raw);
  const extras = RIDE_PREFERENCES.filter((p) =>
    selectedPreferenceIds.includes(p.id)
  ).reduce((sum, p) => sum + p.priceDelta, 0);
  return baseTotal + extras;
}

export function formatSom(amount: number): string {
  return `${amount.toLocaleString('ru-RU')} сом`;
}

export function formatDistanceRu(meters: number): string {
  if (meters < 1000) {
    return `${Math.max(50, Math.round(meters / 10) * 10)} м`;
  }
  return `${(meters / 1000).toFixed(1).replace('.', ',')} км`;
}

export function formatDurationRu(millis: number): string {
  const mins = Math.max(1, Math.round(millis / 60000));
  return `${mins} мин`;
}

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function calculateBearing(from: LatLngPoint, to: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function interpolatePath(
  path: LatLngPoint[],
  progress: number
): {position: LatLngPoint; heading: number; segmentIndex: number} {
  if (path.length === 0) {
    return {position: DEFAULT_CENTER, heading: 0, segmentIndex: 0};
  }
  if (path.length === 1 || progress <= 0) {
    const heading =
      path.length > 1 ? calculateBearing(path[0], path[1]) : 0;
    return {position: path[0], heading, segmentIndex: 0};
  }
  if (progress >= 1) {
    const last = path.length - 1;
    const heading = calculateBearing(path[last - 1], path[last]);
    return {position: path[last], heading, segmentIndex: last};
  }

  const segLengths: number[] = [];
  let totalDist = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const len = haversineMeters(path[i], path[i + 1]);
    segLengths.push(len);
    totalDist += len;
  }

  if (totalDist <= 0) {
    return {position: path[0], heading: 0, segmentIndex: 0};
  }

  const targetDist = totalDist * progress;
  let covered = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (covered + segLen >= targetDist && segLen > 0) {
      const localT = (targetDist - covered) / segLen;
      const p1 = path[i];
      const p2 = path[i + 1];
      return {
        position: {
          lat: p1.lat + (p2.lat - p1.lat) * localT,
          lng: p1.lng + (p2.lng - p1.lng) * localT,
        },
        heading: calculateBearing(p1, p2),
        segmentIndex: i,
      };
    }
    covered += segLen;
  }

  const last = path.length - 1;
  return {
    position: path[last],
    heading: calculateBearing(path[last - 1], path[last]),
    segmentIndex: last,
  };
}
