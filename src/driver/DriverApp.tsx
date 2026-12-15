import React, {useCallback, useEffect, useRef, useState} from 'react';
import type {Session, SupabaseClient} from '@supabase/supabase-js';
import {
  Banknote,
  Car,
  CheckCircle2,
  LogOut,
  MapPin,
  MessageSquareText,
  Navigation,
  Phone,
  Power,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import {driverLoginEmail, errorTextRu, getSupabase} from '../lib/supabase';
import {formatSom} from '../data/tariffs';
import {splitFare} from '../config';
import {beep} from '../lib/beep';

type OrderStatus = 'searching' | 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';

interface OpenOrder {
  id: string;
  created_at: string;
  pickup_label: string;
  pickup_lat: number;
  pickup_lng: number;
  dest_label: string;
  dest_lat: number;
  dest_lng: number;
  tariff_id: string;
  preferences: string[];
  price: number;
  distance_m: number;
  duration_s: number;
  payment_type: 'cash' | 'qr' | 'card';
  cash_change: string | null;
  comment: string | null;
  source: 'app' | 'phone';
  distance_to_pickup_m: number | null;
}

interface ActiveOrder extends OpenOrder {
  status: OrderStatus;
  passenger_name: string;
  passenger_phone: string;
}

interface DriverMe {
  id: string;
  full_name: string;
  phone: string;
  car_model: string;
  car_color: string;
  plate_number: string;
  tariff_ids: string[];
  is_active: boolean;
  is_online: boolean;
  active_order: ActiveOrder | null;
  today_completed: number;
  today_earned: number;
  /** 20% службе с завершённых сегодня поездок (нужно передать в службу) */
  today_org_fee?: number;
}

const POLL_MS = 4000;
const LOCATION_SEND_MS = 5000;

const TARIFF_NAMES: Record<string, string> = {
  economy: 'Эконом',
  comfort: 'Комфорт',
  comfort_plus: 'Комфорт+',
  together: 'Вместе',
  cargo: 'Грузотакси',
  food: 'Доставка еды',
  business: 'Бизнес (старый тариф)',
};

const PREF_NAMES: Record<string, string> = {
  child_seat: 'Детское кресло',
  pet: 'Питомец',
  ac: 'Кондиционер',
  silent: 'Тишина в салоне',
  trunk: 'Пустой багажник',
};

const CHANGE_NAMES: Record<string, string> = {
  exact: 'без сдачи',
  '500': 'сдача с 500',
  '1000': 'сдача с 1000',
  '2000': 'сдача с 2000',
};

function km(meters: number | null | undefined): string {
  if (meters == null) return '—';
  return meters < 1000 ? `${Math.round(meters)} м` : `${(meters / 1000).toFixed(1)} км`;
}

function navUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

function paymentText(o: OpenOrder): string {
  if (o.payment_type === 'qr') return 'QR (MBank / Элсом)';
  const change = o.cash_change ? `, ${CHANGE_NAMES[o.cash_change] ?? ''}` : '';
  return `Наличные${change}`;
}

export default function DriverApp() {
  const supabase = getSupabase('driver');
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.title = 'В путь — Водитель';
    if (!supabase) {
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(({data}) => {
      setSession(data.session);
      setReady(true);
    });
    const {data} = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  if (!supabase) {
    return (
      <Shell>
        <p className="text-sm text-[#76767A]">
          База данных не подключена. Укажите VITE_SUPABASE_URL и VITE_SUPABASE_KEY (см. README).
        </p>
      </Shell>
    );
  }
  if (!ready) return <Shell><Spinner /></Shell>;
  if (!session) return <DriverLogin supabase={supabase} />;
  return <DriverHome supabase={supabase} />;
}

function Shell({children}: {children: React.ReactNode}) {
  return (
    <div className="min-h-screen bg-[#F7F7F8] text-[#19191C]">
      <div className="mx-auto max-w-md px-4 py-5 space-y-4">{children}</div>
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex justify-center py-16">
      <div className="h-10 w-10 rounded-full border-4 border-[#FCE000] border-t-[#19191C] animate-spin" />
    </div>
  );
}

function DriverLogin({supabase}: {supabase: SupabaseClient}) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = driverLoginEmail(phone);
    if (!email) {
      setError('Проверьте номер телефона.');
      return;
    }
    setBusy(true);
    setError(null);
    const {error: err} = await supabase.auth.signInWithPassword({email, password});
    setBusy(false);
    if (err) setError(errorTextRu(err));
  };

  return (
    <Shell>
      <div className="pt-10 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FCE000]">
          <Car className="h-7 w-7" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-extrabold">В путь · Водитель</h1>
        <p className="mt-1 text-sm text-[#76767A]">Логин и пароль выдаёт диспетчер</p>
      </div>
      <form onSubmit={submit} className="space-y-3 rounded-3xl bg-white p-5 shadow-sm">
        <input
          type="tel"
          inputMode="tel"
          autoComplete="username"
          placeholder="Телефон, например 0700 123 456"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="h-12 w-full rounded-xl border border-black/10 px-4 text-base focus:border-[#19191C] focus:outline-none"
        />
        <input
          type="password"
          autoComplete="current-password"
          placeholder="Пароль"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-12 w-full rounded-xl border border-black/10 px-4 text-base focus:border-[#19191C] focus:outline-none"
        />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy || !phone || !password}
          className="h-12 w-full rounded-2xl bg-[#FCE000] font-extrabold disabled:bg-[#E5E5E8] disabled:text-[#8E8E93]"
        >
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
    </Shell>
  );
}

function DriverHome({supabase}: {supabase: SupabaseClient}) {
  const [me, setMe] = useState<DriverMe | null>(null);
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [gpsState, setGpsState] = useState<'off' | 'ok' | 'denied' | 'unavailable'>('off');
  const [confirmRelease, setConfirmRelease] = useState(false);
  const seenOrderIds = useRef<Set<string>>(new Set());
  const lastPosition = useRef<{lat: number; lng: number; heading: number} | null>(null);

  const refresh = useCallback(async () => {
    const {data, error: err} = await supabase.rpc('driver_me');
    if (err) {
      // Аккаунт не водителя (например, диспетчер) или удалён.
      if (['forbidden', 'driver_not_found'].includes(err.message)) {
        setError('Этот аккаунт не является водителем.');
      }
      return;
    }
    const next = data as DriverMe;
    setMe(next);
    if (next.is_online && !next.active_order) {
      const {data: orders} = await supabase.rpc('driver_open_orders');
      const list = (orders as OpenOrder[] | null) ?? [];
      const hasNew = list.some((o) => !seenOrderIds.current.has(o.id));
      if (hasNew && seenOrderIds.current.size + list.length > 0) beep();
      list.forEach((o) => seenOrderIds.current.add(o.id));
      setOpenOrders(list);
    } else {
      setOpenOrders([]);
    }
  }, [supabase]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const isOnline = Boolean(me?.is_online);

  // GPS: пока водитель на линии, отправляем координаты каждые 5 секунд.
  useEffect(() => {
    if (!isOnline) {
      setGpsState('off');
      return;
    }
    if (!navigator.geolocation) {
      setGpsState('unavailable');
      return;
    }
    let lastFixAt = 0;
    const onFix = (pos: GeolocationPosition) => {
      setGpsState('ok');
      lastFixAt = Date.now();
      const heading = pos.coords.heading;
      lastPosition.current = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        heading: heading != null && Number.isFinite(heading) ? heading : 0,
      };
    };
    const onError = (err: GeolocationPositionError) =>
      setGpsState(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');

    const watchId = navigator.geolocation.watchPosition(onFix, onError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 20000,
    });

    const sendCurrent = () => {
      const p = lastPosition.current;
      if (!p) return;
      // Запрос Supabase выполняется только при await/then.
      supabase
        .rpc('driver_update_location', {p_lat: p.lat, p_lng: p.lng, p_heading: p.heading})
        .then(() => undefined);
    };
    const tick = () => {
      // Некоторые телефоны «усыпляют» watchPosition — тогда спрашиваем GPS сами.
      if (Date.now() - lastFixAt > 15000) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            onFix(pos);
            sendCurrent();
          },
          onError,
          {enableHighAccuracy: true, maximumAge: 10000, timeout: 10000}
        );
        return;
      }
      sendCurrent();
    };
    tick();
    const timer = window.setInterval(tick, LOCATION_SEND_MS);
    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(timer);
    };
  }, [isOnline, supabase]);

  // Экран не гаснет, пока водитель на линии (если телефон поддерживает).
  useEffect(() => {
    if (!isOnline || !('wakeLock' in navigator)) return;
    let lock: {release: () => Promise<void>} | null = null;
    const request = async () => {
      try {
        lock = await (navigator as unknown as {wakeLock: {request: (t: string) => Promise<{release: () => Promise<void>}>}}).wakeLock.request('screen');
      } catch {
        // ignore
      }
    };
    void request();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, [isOnline]);

  const run = async (id: string, fn: string, args: Record<string, unknown>) => {
    setBusyId(id);
    setError(null);
    const {error: err} = await supabase.rpc(fn, args);
    setBusyId(null);
    if (err) setError(errorTextRu(err));
    setConfirmRelease(false);
    await refresh();
  };

  const toggleOnline = () => {
    seenOrderIds.current = new Set();
    void run('online', 'driver_set_online', {p_online: !isOnline});
  };

  const logout = async () => {
    if (isOnline) await supabase.rpc('driver_set_online', {p_online: false});
    await supabase.auth.signOut();
  };

  if (!me) {
    return (
      <Shell>
        {error ? (
          <div className="space-y-3 rounded-3xl bg-white p-5">
            <p className="text-sm text-red-600">{error}</p>
            <button type="button" onClick={logout} className="text-sm font-bold underline">
              Выйти
            </button>
          </div>
        ) : (
          <Spinner />
        )}
      </Shell>
    );
  }

  const active = me.active_order;

  return (
    <Shell>
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate font-display text-lg font-extrabold">{me.full_name}</div>
          <div className="truncate text-xs text-[#76767A]">
            {me.car_color} {me.car_model} · <span className="font-mono-plate">{me.plate_number}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          aria-label="Выйти"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white border border-black/10"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </div>

      {!me.is_active && (
        <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">
          Аккаунт заблокирован диспетчером. Свяжитесь с диспетчером.
        </div>
      )}

      {/* Online toggle + stats */}
      <div className="rounded-3xl bg-white p-4 shadow-sm space-y-3">
        <button
          type="button"
          disabled={!me.is_active || busyId === 'online' || Boolean(active)}
          onClick={toggleOnline}
          className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-base font-extrabold transition-colors disabled:opacity-60 ${
            isOnline ? 'bg-[#19191C] text-[#FCE000]' : 'bg-[#FCE000] text-[#19191C]'
          }`}
        >
          <Power className="h-5 w-5" />
          {isOnline ? 'На линии — нажмите, чтобы уйти' : 'Выйти на линию'}
        </button>
        {isOnline && gpsState === 'denied' && (
          <p className="text-xs text-red-600">
            Разрешите доступ к геолокации в настройках браузера — иначе пассажир не увидит машину.
          </p>
        )}
        {isOnline && gpsState === 'unavailable' && (
          <p className="text-xs text-amber-700">GPS недоступен. Включите геолокацию на телефоне.</p>
        )}
        {isOnline && (
          <p className="text-xs text-[#76767A]">
            Держите эту страницу открытой: когда экран выключен, заказы и GPS не приходят.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-[#F7F7F8] p-3">
            <div className="text-xl font-extrabold tabular-nums">{me.today_completed}</div>
            <div className="text-xs text-[#76767A]">поездок сегодня</div>
          </div>
          <div className="rounded-2xl bg-[#F7F7F8] p-3">
            <div className="text-xl font-extrabold tabular-nums">{formatSom(me.today_earned)}</div>
            <div className="text-xs text-[#76767A]">ваши 80% и чаевые сегодня</div>
            {me.today_org_fee != null && me.today_org_fee > 0 && (
              <div className="mt-1 text-[11px] font-semibold text-[#B45309]">
                службе 20%: {formatSom(me.today_org_fee)}
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Active order */}
      {active && (
        <div className="rounded-3xl bg-white p-4 shadow-sm space-y-4 border-2 border-[#FCE000]">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-[#FCE000] px-3 py-1 text-xs font-extrabold">
              {active.status === 'accepted' && 'Едете к пассажиру'}
              {active.status === 'arrived' && 'Ожидаете пассажира'}
              {active.status === 'in_progress' && 'В пути'}
            </span>
            <span className="text-right">
              <span className="block text-lg font-extrabold tabular-nums">{formatSom(active.price)}</span>
              <span className="block text-[11px] text-[#76767A] tabular-nums">
                вам {formatSom(splitFare(active.price).driver)} · службе {formatSom(splitFare(active.price).org)}
              </span>
            </span>
          </div>

          <OrderRoute order={active} />

          <div className="rounded-2xl bg-[#F7F7F8] p-3 text-sm space-y-1">
            <div className="font-bold">{active.passenger_name}</div>
            <div className="flex items-center gap-1.5 text-[#76767A]">
              {active.payment_type === 'qr' ? <QrCode className="h-4 w-4" /> : <Banknote className="h-4 w-4" />}
              {paymentText(active)}
            </div>
            {active.preferences.length > 0 && (
              <div className="text-xs text-[#76767A]">
                {active.preferences.map((p) => PREF_NAMES[p] ?? p).join(' · ')}
              </div>
            )}
            {active.comment && (
              <div className="flex items-start gap-1.5 text-xs">
                <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {active.comment}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`tel:${active.passenger_phone}`}
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#F4F4F6] text-sm font-bold"
            >
              <Phone className="h-4 w-4" /> Позвонить
            </a>
            <a
              href={
                active.status === 'in_progress'
                  ? navUrl(active.dest_lat, active.dest_lng)
                  : navUrl(active.pickup_lat, active.pickup_lng)
              }
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[#F4F4F6] text-sm font-bold"
            >
              <Navigation className="h-4 w-4" /> Навигатор
            </a>
          </div>

          {active.status === 'accepted' && (
            <BigButton busy={busyId === active.id} onClick={() => run(active.id, 'driver_advance_order', {p_order_id: active.id, p_status: 'arrived'})}>
              Я на месте
            </BigButton>
          )}
          {active.status === 'arrived' && (
            <BigButton busy={busyId === active.id} onClick={() => run(active.id, 'driver_advance_order', {p_order_id: active.id, p_status: 'in_progress'})}>
              Пассажир сел — начать поездку
            </BigButton>
          )}
          {active.status === 'in_progress' && (
            <BigButton busy={busyId === active.id} onClick={() => run(active.id, 'driver_advance_order', {p_order_id: active.id, p_status: 'completed'})}>
              <CheckCircle2 className="h-5 w-5" /> Завершить · взять с клиента {formatSom(active.price)}
            </BigButton>
          )}

          {(active.status === 'accepted' || active.status === 'arrived') &&
            (confirmRelease ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => run(active.id, 'driver_release_order', {p_order_id: active.id})}
                  className="h-11 rounded-2xl bg-red-600 text-sm font-bold text-white"
                >
                  Да, отказаться
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRelease(false)}
                  className="h-11 rounded-2xl border border-black/10 text-sm font-bold"
                >
                  Нет
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRelease(true)}
                className="h-11 w-full rounded-2xl border border-black/10 text-sm font-bold text-[#76767A]"
              >
                Отказаться от заказа
              </button>
            ))}
        </div>
      )}

      {/* Open orders */}
      {!active && isOnline && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-extrabold">Новые заказы</h2>
            <button type="button" onClick={() => void refresh()} aria-label="Обновить" className="p-2">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
          {openOrders.length === 0 && (
            <div className="rounded-3xl bg-white p-6 text-center text-sm text-[#76767A]">
              Пока заказов нет. Новый заказ появится здесь со звуком.
            </div>
          )}
          {openOrders.map((o) => (
            <div key={o.id} className="rounded-3xl bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">
                  {TARIFF_NAMES[o.tariff_id] ?? o.tariff_id}
                  {o.distance_to_pickup_m != null && (
                    <span className="text-[#76767A]"> · до клиента {km(o.distance_to_pickup_m)}</span>
                  )}
                </span>
                <span className="text-right">
                  <span className="block text-lg font-extrabold tabular-nums">{formatSom(o.price)}</span>
                  <span className="block text-[11px] text-[#76767A] tabular-nums">
                    вам {formatSom(splitFare(o.price).driver)}
                  </span>
                </span>
              </div>
              <OrderRoute order={o} />
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#76767A]">
                <span>{paymentText(o)}</span>
                {o.distance_m > 0 && <span>поездка {km(o.distance_m)}</span>}
                {o.preferences.map((p) => (
                  <span key={p}>{PREF_NAMES[p] ?? p}</span>
                ))}
                {o.source === 'phone' && <span>заказ по телефону</span>}
              </div>
              {o.comment && <p className="text-xs">«{o.comment}»</p>}
              <BigButton busy={busyId === o.id} onClick={() => run(o.id, 'driver_accept_order', {p_order_id: o.id})}>
                Принять
              </BigButton>
            </div>
          ))}
        </div>
      )}

      {!active && !isOnline && me.is_active && (
        <div className="rounded-3xl bg-white p-6 text-center text-sm text-[#76767A]">
          Выйдите на линию, чтобы получать заказы.
        </div>
      )}
    </Shell>
  );
}

function OrderRoute({order}: {order: OpenOrder}) {
  return (
    <div className="space-y-2 text-sm">
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#19191C]" />
        <span className="font-semibold">{order.pickup_label}</span>
      </div>
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#B0B0B5]" />
        <span>{order.dest_label}</span>
      </div>
    </div>
  );
}

function BigButton({
  children,
  onClick,
  busy,
}: {
  children: React.ReactNode;
  onClick: () => void;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#FCE000] text-base font-extrabold text-[#19191C] active:scale-[0.99] disabled:opacity-60"
    >
      {busy ? 'Подождите…' : children}
    </button>
  );
}
