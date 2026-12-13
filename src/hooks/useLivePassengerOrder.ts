import {useCallback, useEffect, useRef, useState} from 'react';
import {getSupabase, isLiveMode, rpcErrorCode} from '../lib/supabase';
import type {PaymentType, TariffId} from '../types/taxi';

export type LiveOrderStatus =
  | 'searching'
  | 'accepted'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface LiveDriver {
  name: string;
  phone: string;
  car_model: string;
  car_color: string;
  plate_number: string;
  trips_count: number;
  rating: number | null;
  lat: number | null;
  lng: number | null;
  heading: number | null;
}

export interface LiveOrder {
  id: string;
  status: LiveOrderStatus;
  cancelled_by: 'passenger' | 'driver' | 'dispatcher' | 'system' | null;
  price: number;
  tariff_id: TariffId;
  payment_type: PaymentType;
  pickup_label: string;
  pickup_lat: number;
  pickup_lng: number;
  dest_label: string;
  dest_lat: number;
  dest_lng: number;
  distance_m: number;
  duration_s: number;
  rating: number | null;
  driver: LiveDriver | null;
}

export interface CreateOrderParams {
  passengerName: string;
  passengerPhone: string;
  pickupLabel: string;
  pickupLat: number;
  pickupLng: number;
  destLabel: string;
  destLat: number;
  destLng: number;
  tariffId: TariffId;
  preferences: string[];
  price: number;
  distanceMeters: number;
  durationSeconds: number;
  paymentType: PaymentType;
  cashChange?: string;
  comment?: string;
}

const POLL_MS = 3000;
const ACTIVE: LiveOrderStatus[] = ['searching', 'accepted', 'arrived', 'in_progress'];

/**
 * Настоящий заказ пассажира: создание, отмена, оценка и обновление статуса
 * каждые 3 секунды (машина на карте, «водитель на месте» и т.д.).
 */
export function useLivePassengerOrder() {
  const supabase = getSupabase('passenger');
  const [order, setOrder] = useState<LiveOrder | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const orderIdRef = useRef<string | null>(null);

  const fetchOrder = useCallback(
    async (orderId: string | null) => {
      if (!supabase) return null;
      const {data, error} = await supabase.rpc('passenger_order', {p_order_id: orderId});
      if (error) throw error;
      return (data as LiveOrder | null) ?? null;
    },
    [supabase]
  );

  // После перезагрузки страницы — вернуть активный заказ, если он есть.
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    (async () => {
      const {data} = await supabase.auth.getSession();
      if (!data.session || cancelled) return;
      try {
        const active = await fetchOrder(null);
        if (active && !cancelled) {
          orderIdRef.current = active.id;
          setOrder(active);
        }
      } catch {
        // нет сети — просто остаёмся на форме заказа
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, fetchOrder]);

  // Опрос статуса, пока заказ активен.
  const isActive = order ? ACTIVE.includes(order.status) : false;
  useEffect(() => {
    if (!supabase || !isActive || !orderIdRef.current) return;
    let stopped = false;
    const tick = async () => {
      if (stopped || document.visibilityState === 'hidden') return;
      try {
        const next = await fetchOrder(orderIdRef.current);
        if (!stopped && next) setOrder(next);
      } catch {
        // временная ошибка сети — попробуем на следующем шаге
      }
    };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [supabase, isActive, fetchOrder]);

  const createOrder = useCallback(
    async (p: CreateOrderParams): Promise<boolean> => {
      if (!supabase) return false;
      setIsSubmitting(true);
      setErrorCode(null);
      try {
        // Пассажиру не нужна регистрация: создаём анонимную сессию.
        const {data: sessionData} = await supabase.auth.getSession();
        if (!sessionData.session) {
          const {error: signInError} = await supabase.auth.signInAnonymously();
          if (signInError) throw signInError;
        }
        const {data, error} = await supabase.rpc('create_order', {
          p_passenger_name: p.passengerName,
          p_passenger_phone: p.passengerPhone,
          p_pickup_label: p.pickupLabel,
          p_pickup_lat: p.pickupLat,
          p_pickup_lng: p.pickupLng,
          p_dest_label: p.destLabel,
          p_dest_lat: p.destLat,
          p_dest_lng: p.destLng,
          p_tariff_id: p.tariffId,
          p_preferences: p.preferences,
          p_price: Math.round(p.price),
          p_distance_m: Math.round(p.distanceMeters),
          p_duration_s: Math.round(p.durationSeconds),
          p_payment_type: p.paymentType,
          p_cash_change: p.paymentType === 'cash' ? p.cashChange ?? null : null,
          p_comment: p.comment?.trim() || null,
        });
        if (error) throw error;
        orderIdRef.current = data as string;
        const created = await fetchOrder(orderIdRef.current);
        setOrder(created);
        return true;
      } catch (err) {
        setErrorCode(rpcErrorCode(err));
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [supabase, fetchOrder]
  );

  const cancelOrder = useCallback(async (): Promise<boolean> => {
    if (!supabase || !orderIdRef.current) return false;
    const {error} = await supabase.rpc('cancel_my_order', {p_order_id: orderIdRef.current});
    if (error) {
      const code = rpcErrorCode(error);
      setErrorCode(code);
      // Возможно, водитель уже начал поездку — обновим статус.
      try {
        const next = await fetchOrder(orderIdRef.current);
        if (next) setOrder(next);
      } catch {
        // ignore
      }
      return false;
    }
    orderIdRef.current = null;
    setOrder(null);
    return true;
  }, [supabase, fetchOrder]);

  const rateOrder = useCallback(
    async (rating: number, tip: number) => {
      if (!supabase || !orderIdRef.current) return;
      await supabase.rpc('rate_order', {
        p_order_id: orderIdRef.current,
        p_rating: rating,
        p_tip: tip,
      });
    },
    [supabase]
  );

  /** Забыть завершённый/отменённый заказ и вернуться к форме. */
  const clearOrder = useCallback(() => {
    orderIdRef.current = null;
    setOrder(null);
  }, []);

  return {
    enabled: isLiveMode,
    order,
    errorCode,
    clearError: () => setErrorCode(null),
    isSubmitting,
    createOrder,
    cancelOrder,
    rateOrder,
    clearOrder,
  };
}
