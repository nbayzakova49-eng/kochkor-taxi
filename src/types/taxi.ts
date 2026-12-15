export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface LocationPoint {
  id: string;
  label: string;
  address: string;
  coords: LatLngPoint;
}

export type TariffId =
  | 'economy'
  | 'together'
  | 'comfort'
  | 'comfort_plus'
  | 'cargo'
  | 'food';

/** Вид услуги: поездка, перевозка груза или доставка */
export type ServiceKind = 'ride' | 'cargo' | 'delivery';

export interface Tariff {
  id: TariffId;
  name: string;
  subtitle: string;
  baseFare: number;
  perKm: number;
  perMin: number;
  minFare: number;
  etaMins: number;
  seats: number;
  /** Фото машины; если пусто — показывается иконка */
  imageUrl?: string;
  kind: ServiceKind;
  carModels: string[];
  accentColor: string;
}

export interface RidePreference {
  id: string;
  label: string;
  priceDelta: number;
}

export type PaymentType = 'cash' | 'card' | 'qr';

export type CashChangeOption = 'exact' | '500' | '1000' | '2000';

export interface SavedCard {
  id: string;
  brand: 'Элкарт' | 'Visa' | 'Mastercard';
  last4: string;
  expiry: string;
}

export interface PaymentSelection {
  type: PaymentType;
  cardId?: string;
  cashChange?: CashChangeOption;
}

export interface DriverInfo {
  name: string;
  rating: string;
  tripsCount: number;
  carModel: string;
  carColor: string;
  plateNumber: string;
  avatarUrl: string;
  phone: string;
}

export type RidePhase =
  | 'planning'
  | 'searching'
  | 'approaching'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  /** Заявка отправлена диспетчеру в WhatsApp (режим без базы) */
  | 'sent';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'driver';
  text: string;
  time: string;
}

export interface RideRecord {
  id: string;
  createdAt: string;
  pickupLabel: string;
  destinationLabel: string;
  pickupCoords: LatLngPoint;
  destinationCoords: LatLngPoint;
  tariffId: TariffId;
  tariffName: string;
  totalPrice: number;
  tipAmount: number;
  paymentSummary: string;
  paymentType: PaymentType;
  distanceMeters: number;
  durationMillis: number;
  driverName: string;
  driverCar: string;
  ratingGiven: number | null;
}
