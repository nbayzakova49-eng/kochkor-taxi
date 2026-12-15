import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type {Session, SupabaseClient} from '@supabase/supabase-js';
import {AdvancedMarker, APIProvider, Map as GoogleMap} from '@vis.gl/react-google-maps';
import {
  Ban,
  Car,
  CheckCircle2,
  KeyRound,
  LogOut,
  MapPin,
  Phone,
  PhoneCall,
  Plus,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import {errorTextRu, getSupabase} from '../lib/supabase';
import {beep} from '../lib/beep';
import {
  calculateTariffPrice,
  DEFAULT_CENTER,
  formatSom,
  haversineMeters,
  TARIFFS,
} from '../data/tariffs';
import {ADMIN_API_ENABLED, splitFare} from '../config';
import {AddressSearchInput} from '../components/AddressSearchInput';
import type {LocationPoint, TariffId} from '../types/taxi';

const MAPS_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';
const MAP_ID = (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID as string) || 'DEMO_MAP_ID';
const POLL_MS = 4000;

type OrderStatus = 'searching' | 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';

interface Order {
  id: string;
  passenger_id: string | null;
  source: 'app' | 'phone';
  passenger_name: string;
  passenger_phone: string;
  pickup_label: string;
  pickup_lat: number;
  pickup_lng: number;
  dest_label: string;
  dest_lat: number;
  dest_lng: number;
  tariff_id: TariffId;
  preferences: string[];
  price: number;
  payment_type: 'cash' | 'qr' | 'card';
  comment: string | null;
  status: OrderStatus;
  driver_id: string | null;
  cancelled_by: string | null;
  rating: number | null;
  created_at: string;
}

interface Driver {
  id: string;
  full_name: string;
  phone: string;
  car_model: string;
  car_color: string;
  plate_number: string;
  tariff_ids: TariffId[];
  is_active: boolean;
  is_online: boolean;
  gps_fresh: boolean;
  lat: number | null;
  lng: number | null;
  active_order_id: string | null;
  today_completed: number;
}

interface Overview {
  orders: Order[];
  drivers: Driver[];
  stats: {
    today_orders: number;
    today_completed: number;
    today_revenue: number;
    /** 20% службе */
    today_org_fee?: number;
    /** 80% водителям + чаевые */
    today_drivers_share?: number;
  };
}

const ACTIVE_STATUSES: OrderStatus[] = ['searching', 'accepted', 'arrived', 'in_progress'];

const STATUS_LABEL: Record<OrderStatus, string> = {
  searching: 'Ищет машину',
  accepted: 'Водитель едет',
  arrived: 'Водитель на месте',
  in_progress: 'В пути',
  completed: 'Завершён',
  cancelled: 'Отменён',
};

const STATUS_STYLE: Record<OrderStatus, string> = {
  searching: 'bg-red-100 text-red-800',
  accepted: 'bg-[#FCE000] text-[#19191C]',
  arrived: 'bg-[#FCE000] text-[#19191C]',
  in_progress: 'bg-[#19191C] text-white',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-[#F0F0F3] text-[#76767A]',
};

const TARIFF_NAMES: Record<string, string> = {
  economy: 'Эконом',
  comfort: 'Комфорт',
  comfort_plus: 'Комфорт+',
  together: 'Вместе',
  cargo: 'Грузотакси',
  food: 'Доставка еды',
  business: 'Бизнес (старый тариф)',
};

const CANCELLED_BY: Record<string, string> = {
  passenger: 'пассажиром',
  driver: 'водителем',
  dispatcher: 'диспетчером',
  system: 'автоматически (30 мин)',
};

const ADMIN_ERRORS: Record<string, string> = {
  bad_input: 'Заполните все поля правильно.',
  weak_password: 'Пароль должен быть не короче 8 символов.',
  phone_taken: 'Водитель с таким телефоном уже есть.',
  not_configured: 'На сервере не указан SUPABASE_SECRET_KEY (см. README).',
  forbidden: 'Нет прав диспетчера.',
  not_authenticated: 'Войдите заново.',
  too_many_requests: 'Слишком много запросов. Подождите минуту.',
};

function time(iso: string): string {
  return new Date(iso).toLocaleTimeString('ru-RU', {hour: '2-digit', minute: '2-digit'});
}

const inputCls =
  'h-10 w-full rounded-xl border border-black/10 bg-white px-3 text-sm focus:border-[#19191C] focus:outline-none';

export default function DispatcherApp() {
  const supabase = getSupabase('dispatcher');
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.title = 'В путь — Диспетчер';
    if (!supabase) {
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(({data}) => {
      setSession(data.session);
      setReady(true);
    });
    const {data} = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  if (!supabase) {
    return (
      <Centered>
        <p className="text-sm text-[#76767A]">
          База данных не подключена. Укажите VITE_SUPABASE_URL и VITE_SUPABASE_KEY (см. README).
        </p>
      </Centered>
    );
  }
  if (!ready) return <Centered>Загрузка…</Centered>;
  if (!session) return <DispatcherLogin supabase={supabase} />;
  return (
    <APIProvider apiKey={MAPS_KEY} language="ru" region="KG" libraries={['places', 'marker']}>
      <DispatcherHome supabase={supabase} session={session} />
    </APIProvider>
  );
}

function Centered({children}: {children: React.ReactNode}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F7F8] p-4 text-[#19191C]">
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}

function DispatcherLogin({supabase}: {supabase: SupabaseClient}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const {error: err} = await supabase.auth.signInWithPassword({email: email.trim(), password});
    setBusy(false);
    if (err) setError(err.message === 'Invalid login credentials' ? 'Неверный email или пароль.' : errorTextRu(err));
  };

  return (
    <Centered>
      <form onSubmit={submit} className="space-y-3 rounded-3xl bg-white p-6 shadow-sm">
        <h1 className="font-display text-xl font-extrabold">В путь · Диспетчер</h1>
        <input type="email" autoComplete="username" placeholder="Email" value={email}
          onChange={(e) => setEmail(e.target.value)} className={inputCls + ' h-12'} />
        <input type="password" autoComplete="current-password" placeholder="Пароль" value={password}
          onChange={(e) => setPassword(e.target.value)} className={inputCls + ' h-12'} />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={busy || !email || !password}
          className="h-12 w-full rounded-2xl bg-[#FCE000] font-extrabold disabled:bg-[#E5E5E8]">
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
    </Centered>
  );
}

type Tab = 'orders' | 'drivers' | 'new';

function DispatcherHome({supabase, session}: {supabase: SupabaseClient; session: Session}) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('orders');
  const [forbidden, setForbidden] = useState(false);
  const seenSearching = useRef<Set<string> | null>(null);

  const refresh = useCallback(async () => {
    const {data: d, error: err} = await supabase.rpc('dispatcher_overview');
    if (err) {
      if (err.message === 'forbidden') setForbidden(true);
      return;
    }
    const next = d as Overview;
    // Сигнал при новом заказе, который ищет машину.
    const searching = next.orders.filter((o) => o.status === 'searching').map((o) => o.id);
    if (seenSearching.current) {
      if (searching.some((id) => !seenSearching.current!.has(id))) beep();
      searching.forEach((id) => seenSearching.current!.add(id));
    } else {
      seenSearching.current = new Set(searching);
    }
    setData(next);
  }, [supabase]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const rpc = async (fn: string, args: Record<string, unknown>, okText?: string) => {
    setError(null);
    const {error: err} = await supabase.rpc(fn, args);
    if (err) {
      setError(errorTextRu(err));
      return false;
    }
    if (okText) setNotice(okText);
    await refresh();
    return true;
  };

  const adminCall = async (path: string, body: unknown) => {
    const {data: s} = await supabase.auth.getSession();
    const res = await fetch(path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${s.session?.access_token ?? session.access_token}`,
      },
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as {error?: string};
    if (!res.ok) throw new Error(ADMIN_ERRORS[json.error ?? ''] ?? 'Ошибка сервера.');
    return json;
  };

  const logout = () => void supabase.auth.signOut();

  if (forbidden) {
    return (
      <Centered>
        <div className="space-y-3 rounded-3xl bg-white p-6">
          <p className="text-sm">У этого аккаунта нет прав диспетчера.</p>
          <button type="button" onClick={logout} className="text-sm font-bold underline">Выйти</button>
        </div>
      </Centered>
    );
  }

  const orders = data?.orders ?? [];
  const drivers = data?.drivers ?? [];
  const activeOrders = orders.filter((o) => ACTIVE_STATUSES.includes(o.status));
  const finishedOrders = orders.filter((o) => !ACTIVE_STATUSES.includes(o.status));
  const onlineDrivers = drivers.filter((d) => d.is_online && d.is_active);

  return (
    <div className="min-h-screen bg-[#F7F7F8] text-[#19191C]">
      <header className="sticky top-0 z-20 border-b border-black/8 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="font-display text-lg font-extrabold">В путь · Диспетчер</div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => void refresh()} aria-label="Обновить"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-black/10">
              <RefreshCw className="h-4 w-4" />
            </button>
            <button type="button" onClick={logout} aria-label="Выйти"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-black/10">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-4 py-4">
        {/* Stats */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Активных заказов" value={String(activeOrders.length)} />
          <Stat label="Водителей на линии" value={`${onlineDrivers.length} / ${drivers.length}`} />
          <Stat label="Заказов сегодня" value={String(data?.stats.today_orders ?? 0)}
            hint={`завершено ${data?.stats.today_completed ?? 0}`} />
          <Stat label="Выручка сегодня" value={formatSom(data?.stats.today_revenue ?? 0)}
            hint={`службе 20%: ${formatSom(data?.stats.today_org_fee ?? splitFare(data?.stats.today_revenue ?? 0).org)} · водителям 80%: ${formatSom(data?.stats.today_drivers_share ?? splitFare(data?.stats.today_revenue ?? 0).driver)}`} />
        </div>

        {error && (
          <div role="alert" className="flex justify-between gap-3 rounded-2xl bg-red-50 p-3 text-sm text-red-700">
            {error}
            <button type="button" onClick={() => setError(null)} className="font-bold">✕</button>
          </div>
        )}
        {notice && (
          <div role="status" className="flex justify-between gap-3 rounded-2xl bg-green-50 p-3 text-sm text-green-800">
            {notice}
            <button type="button" onClick={() => setNotice(null)} className="font-bold">✕</button>
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[1fr_420px]">
          {/* Left: tabs */}
          <div className="space-y-3">
            <div className="flex gap-2">
              <TabButton active={tab === 'orders'} onClick={() => setTab('orders')}>
                Заказы {activeOrders.length > 0 && `(${activeOrders.length})`}
              </TabButton>
              <TabButton active={tab === 'new'} onClick={() => setTab('new')}>
                <PhoneCall className="h-4 w-4" /> Заказ по телефону
              </TabButton>
              <TabButton active={tab === 'drivers'} onClick={() => setTab('drivers')}>
                <Car className="h-4 w-4" /> Водители
              </TabButton>
            </div>

            {!data && <div className="rounded-3xl bg-white p-6 text-sm">Загрузка…</div>}

            {data && tab === 'orders' && (
              <div className="space-y-3">
                {activeOrders.length === 0 && (
                  <div className="rounded-3xl bg-white p-6 text-center text-sm text-[#76767A]">
                    Активных заказов нет.
                  </div>
                )}
                {activeOrders.map((o) => (
                  <OrderCard key={o.id} order={o} drivers={drivers} onRpc={rpc} />
                ))}
                {finishedOrders.length > 0 && (
                  <>
                    <h3 className="pt-2 text-xs font-semibold uppercase text-[#76767A]">За последние 24 часа</h3>
                    {finishedOrders.slice(0, 40).map((o) => (
                      <OrderCard key={o.id} order={o} drivers={drivers} onRpc={rpc} compact />
                    ))}
                  </>
                )}
              </div>
            )}

            {data && tab === 'new' && (
              <PhoneOrderForm
                drivers={onlineDrivers.filter((d) => !d.active_order_id)}
                onCreate={async (args) => {
                  const ok = await rpc('dispatcher_create_order', args, 'Заказ создан.');
                  if (ok) setTab('orders');
                  return ok;
                }}
              />
            )}

            {data && tab === 'drivers' && (
              <DriversPanel drivers={drivers} onRpc={rpc} adminCall={adminCall}
                onDone={(text) => { setNotice(text); void refresh(); }}
                onError={setError} />
            )}
          </div>

          {/* Right: map */}
          <div className="h-[360px] overflow-hidden rounded-3xl bg-white lg:sticky lg:top-20 lg:h-[calc(100vh-180px)]">
            {MAPS_KEY ? (
              <GoogleMap mapId={MAP_ID} defaultCenter={DEFAULT_CENTER} defaultZoom={13}
                gestureHandling="greedy" disableDefaultUI clickableIcons={false}
                style={{width: '100%', height: '100%'}}>
                {drivers.filter((d) => d.is_online && d.lat != null && d.lng != null).map((d) => (
                  <AdvancedMarker key={d.id} position={{lat: d.lat!, lng: d.lng!}} title={`${d.full_name} · ${d.plate_number}`}>
                    <div className={`rounded-full px-2 py-1 text-[11px] font-bold shadow ${
                      d.active_order_id ? 'bg-[#19191C] text-white' : 'bg-[#FCE000] text-[#19191C]'
                    } ${d.gps_fresh ? '' : 'opacity-50'}`}>
                      🚕 {d.full_name.split(' ')[0]}
                    </div>
                  </AdvancedMarker>
                ))}
                {activeOrders.filter((o) => o.status === 'searching').map((o) => (
                  <AdvancedMarker key={o.id} position={{lat: o.pickup_lat, lng: o.pickup_lng}} title={o.pickup_label}>
                    <div className="rounded-full bg-red-600 px-2 py-1 text-[11px] font-bold text-white shadow">
                      📍 {o.passenger_name}
                    </div>
                  </AdvancedMarker>
                ))}
              </GoogleMap>
            ) : (
              <div className="p-6 text-sm text-[#76767A]">Карта появится после указания ключа Google Maps.</div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function Stat({label, value, hint}: {label: string; value: string; hint?: string}) {
  return (
    <div className="rounded-2xl bg-white p-3">
      <div className="text-xs text-[#76767A]">{label}</div>
      <div className="text-xl font-extrabold tabular-nums">{value}</div>
      {hint && <div className="text-[11px] text-[#76767A]">{hint}</div>}
    </div>
  );
}

function TabButton({active, onClick, children}: {active: boolean; onClick: () => void; children: React.ReactNode}) {
  return (
    <button type="button" onClick={onClick}
      className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-bold ${
        active ? 'bg-[#19191C] text-white' : 'bg-white text-[#19191C] border border-black/10'
      }`}>
      {children}
    </button>
  );
}

type RpcFn = (fn: string, args: Record<string, unknown>, okText?: string) => Promise<boolean>;

function OrderCard({order: o, drivers, onRpc, compact}: {order: Order; drivers: Driver[]; onRpc: RpcFn; compact?: boolean}) {
  const [assignTo, setAssignTo] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const driver = drivers.find((d) => d.id === o.driver_id);
  const canAssign = ['searching', 'accepted', 'arrived'].includes(o.status);
  const candidates = drivers.filter(
    (d) => d.is_active && d.tariff_ids.includes(o.tariff_id) && (!d.active_order_id || d.active_order_id === o.id) && d.id !== o.driver_id
  );

  return (
    <div className={`rounded-3xl bg-white p-4 space-y-2 ${compact ? 'opacity-80' : 'shadow-sm'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[o.status]}`}>
            {STATUS_LABEL[o.status]}
          </span>
          <span className="text-xs text-[#76767A]">
            {time(o.created_at)} · {TARIFF_NAMES[o.tariff_id]} · {o.source === 'phone' ? 'по телефону' : 'с сайта'}
          </span>
        </div>
        <span className="text-right">
          <span className="block font-extrabold tabular-nums">{formatSom(o.price)}</span>
          <span className="block text-[11px] text-[#76767A] tabular-nums">
            службе {formatSom(splitFare(o.price).org)} · водителю {formatSom(splitFare(o.price).driver)}
          </span>
        </span>
      </div>

      <div className="grid gap-1 text-sm sm:grid-cols-2">
        <div className="flex items-start gap-1.5"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{o.pickup_label}</div>
        <div className="flex items-start gap-1.5 text-[#76767A]"><MapPin className="mt-0.5 h-4 w-4 shrink-0" />{o.dest_label}</div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <a href={`tel:${o.passenger_phone}`} className="inline-flex items-center gap-1 font-semibold">
          <Phone className="h-3.5 w-3.5" /> {o.passenger_name} · {o.passenger_phone}
        </a>
        <span className="text-[#76767A]">{o.payment_type === 'qr' ? 'QR' : 'Наличные'}</span>
        {driver && (
          <a href={`tel:${driver.phone}`} className="inline-flex items-center gap-1">
            <Car className="h-3.5 w-3.5" /> {driver.full_name} · {driver.plate_number}
          </a>
        )}
        {o.status === 'cancelled' && o.cancelled_by && (
          <span className="text-[#76767A]">отменён {CANCELLED_BY[o.cancelled_by] ?? ''}</span>
        )}
        {o.rating && <span>★ {o.rating}</span>}
      </div>
      {o.comment && <p className="text-xs">«{o.comment}»</p>}

      {!compact && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {canAssign && (
            <>
              <select value={assignTo} onChange={(e) => setAssignTo(e.target.value)}
                className="h-9 rounded-xl border border-black/10 bg-white px-2 text-sm">
                <option value="">{o.driver_id ? 'Переназначить на…' : 'Назначить водителя…'}</option>
                {candidates.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} · {d.plate_number}{d.is_online ? '' : ' (не на линии)'}
                  </option>
                ))}
              </select>
              <button type="button" disabled={!assignTo}
                onClick={async () => {
                  if (await onRpc('dispatcher_assign_order', {p_order_id: o.id, p_driver_id: assignTo}, 'Водитель назначен.')) setAssignTo('');
                }}
                className="h-9 rounded-xl bg-[#FCE000] px-3 text-sm font-bold disabled:opacity-50">
                Назначить
              </button>
            </>
          )}
          {confirmCancel ? (
            <>
              <button type="button" onClick={() => void onRpc('dispatcher_cancel_order', {p_order_id: o.id}, 'Заказ отменён.')}
                className="h-9 rounded-xl bg-red-600 px-3 text-sm font-bold text-white">Да, отменить</button>
              <button type="button" onClick={() => setConfirmCancel(false)}
                className="h-9 rounded-xl border border-black/10 px-3 text-sm">Нет</button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmCancel(true)}
              className="h-9 rounded-xl border border-black/10 px-3 text-sm text-[#76767A]">Отменить заказ</button>
          )}
        </div>
      )}
    </div>
  );
}

function PhoneOrderForm({drivers, onCreate}: {drivers: Driver[]; onCreate: (args: Record<string, unknown>) => Promise<boolean>}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickup, setPickup] = useState<LocationPoint | null>(null);
  const [dest, setDest] = useState<LocationPoint | null>(null);
  const [tariffId, setTariffId] = useState<TariffId>('economy');
  const [payment, setPayment] = useState<'cash' | 'qr'>('cash');
  const [comment, setComment] = useState('');
  const [driverId, setDriverId] = useState('');
  const [priceText, setPriceText] = useState('');
  const [busy, setBusy] = useState(false);

  // Примерная цена: прямая × 1.3 (как дорога), средняя скорость 35 км/ч.
  const estimate = useMemo(() => {
    if (!pickup || !dest) return null;
    const meters = haversineMeters(pickup.coords, dest.coords) * 1.3;
    const millis = (meters / 35000) * 3_600_000;
    const tariff = TARIFFS.find((t) => t.id === tariffId) ?? TARIFFS[0];
    return {meters, millis, price: calculateTariffPrice(tariff, meters, millis, [])};
  }, [pickup, dest, tariffId]);

  useEffect(() => {
    if (estimate) setPriceText(String(estimate.price));
  }, [estimate]);

  const price = Number(priceText);
  const valid = name.trim() && phone.replace(/\D/g, '').length >= 9 && pickup && dest && Number.isFinite(price) && price > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || !pickup || !dest) return;
    setBusy(true);
    const ok = await onCreate({
      p_passenger_name: name.trim(),
      p_passenger_phone: phone,
      p_pickup_label: pickup.label,
      p_pickup_lat: pickup.coords.lat,
      p_pickup_lng: pickup.coords.lng,
      p_dest_label: dest.label,
      p_dest_lat: dest.coords.lat,
      p_dest_lng: dest.coords.lng,
      p_tariff_id: tariffId,
      p_preferences: [],
      p_price: Math.round(price),
      p_distance_m: Math.round(estimate?.meters ?? 0),
      p_duration_s: Math.round((estimate?.millis ?? 0) / 1000),
      p_payment_type: payment,
      p_comment: comment.trim() || null,
      p_driver_id: driverId || null,
    });
    setBusy(false);
    if (ok) {
      setName(''); setPhone(''); setPickup(null); setDest(null); setComment(''); setDriverId('');
    }
  };

  const noop = () => undefined;

  return (
    <form onSubmit={submit} className="space-y-3 rounded-3xl bg-white p-4 shadow-sm">
      <div className="grid gap-2 sm:grid-cols-2">
        <input className={inputCls} placeholder="Имя пассажира" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} />
        <input className={inputCls} type="tel" placeholder="Телефон пассажира" value={phone} onChange={(e) => setPhone(e.target.value.slice(0, 20))} />
      </div>
      <AddressSearchInput role="pickup" value={pickup} placeholder="Откуда" biasCenter={DEFAULT_CENTER}
        isPickingOnMap={false} onTogglePickOnMap={noop} onSelect={setPickup} onClear={() => setPickup(null)} lang="ru" />
      <AddressSearchInput role="destination" value={dest} placeholder="Куда" biasCenter={pickup?.coords ?? DEFAULT_CENTER}
        isPickingOnMap={false} onTogglePickOnMap={noop} onSelect={setDest} onClear={() => setDest(null)} lang="ru" />
      <div className="grid gap-2 sm:grid-cols-3">
        <select className={inputCls} value={tariffId} onChange={(e) => setTariffId(e.target.value as TariffId)}>
          {TARIFFS.map((t) => <option key={t.id} value={t.id}>{TARIFF_NAMES[t.id]}</option>)}
        </select>
        <select className={inputCls} value={payment} onChange={(e) => setPayment(e.target.value as 'cash' | 'qr')}>
          <option value="cash">Наличные</option>
          <option value="qr">QR (MBank / Элсом)</option>
        </select>
        <label className="relative">
          <input className={inputCls + ' pr-12'} inputMode="numeric" placeholder="Цена" value={priceText}
            onChange={(e) => setPriceText(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          <span className="pointer-events-none absolute right-3 top-2.5 text-sm text-[#76767A]">сом</span>
        </label>
      </div>
      <input className={inputCls} placeholder="Комментарий водителю" value={comment} onChange={(e) => setComment(e.target.value.slice(0, 300))} />
      <select className={inputCls} value={driverId} onChange={(e) => setDriverId(e.target.value)}>
        <option value="">Отправить всем свободным водителям</option>
        {drivers.filter((d) => d.tariff_ids.includes(tariffId)).map((d) => (
          <option key={d.id} value={d.id}>Сразу назначить: {d.full_name} · {d.plate_number}</option>
        ))}
      </select>
      <button type="submit" disabled={!valid || busy}
        className="h-12 w-full rounded-2xl bg-[#FCE000] font-extrabold disabled:bg-[#E5E5E8] disabled:text-[#8E8E93]">
        {busy ? 'Создаём…' : `Создать заказ${valid ? ` · ${formatSom(price)}` : ''}`}
      </button>
    </form>
  );
}

function DriversPanel({
  drivers, onRpc, adminCall, onDone, onError,
}: {
  drivers: Driver[];
  onRpc: RpcFn;
  adminCall: (path: string, body: unknown) => Promise<unknown>;
  onDone: (text: string) => void;
  onError: (text: string) => void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const toggleActive = (d: Driver) =>
    onRpc('dispatcher_update_driver', {
      p_driver_id: d.id, p_is_active: !d.is_active, p_car_model: d.car_model,
      p_car_color: d.car_color, p_plate_number: d.plate_number, p_tariff_ids: d.tariff_ids,
    }, d.is_active ? 'Водитель заблокирован.' : 'Водитель разблокирован.');

  const resetPassword = async (id: string) => {
    try {
      await adminCall(`/api/admin/drivers/${id}/password`, {password: newPassword});
      setResetFor(null);
      setNewPassword('');
      onDone('Пароль изменён. Сообщите его водителю лично.');
    } catch (e) {
      onError((e as Error).message);
    }
  };

  return (
    <div className="space-y-3">
      <button type="button" onClick={() => setShowAdd((v) => !v)}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#FCE000] px-3 text-sm font-bold">
        <UserPlus className="h-4 w-4" /> Добавить водителя
      </button>
      {showAdd && !ADMIN_API_ENABLED && <AddDriverManual />}
      {showAdd && ADMIN_API_ENABLED && (
        <AddDriverForm adminCall={adminCall} onError={onError}
          onDone={(text) => { setShowAdd(false); onDone(text); }} />
      )}
      {drivers.length === 0 && (
        <div className="rounded-3xl bg-white p-6 text-center text-sm text-[#76767A]">Водителей пока нет.</div>
      )}
      {drivers.map((d) => (
        <div key={d.id} className="rounded-3xl bg-white p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold">{d.full_name}</div>
              <div className="text-xs text-[#76767A]">
                {d.car_color} {d.car_model} · <span className="font-mono-plate">{d.plate_number}</span> ·{' '}
                {d.tariff_ids.map((t) => TARIFF_NAMES[t]).join(', ')}
              </div>
            </div>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
              !d.is_active ? 'bg-red-100 text-red-700'
                : d.active_order_id ? 'bg-[#19191C] text-white'
                : d.is_online ? 'bg-green-100 text-green-800' : 'bg-[#F0F0F3] text-[#76767A]'
            }`}>
              {!d.is_active ? 'Заблокирован' : d.active_order_id ? 'На заказе' : d.is_online ? 'Свободен' : 'Не на линии'}
              {d.is_active && d.is_online && !d.gps_fresh ? ' · нет GPS' : ''}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a href={`tel:${d.phone}`} className="inline-flex items-center gap-1 font-semibold"><Phone className="h-3.5 w-3.5" />{d.phone}</a>
            <span className="text-[#76767A]">сегодня поездок: {d.today_completed}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void toggleActive(d)}
              className="inline-flex h-9 items-center gap-1 rounded-xl border border-black/10 px-3 text-sm">
              {d.is_active ? <><Ban className="h-4 w-4" /> Заблокировать</> : <><CheckCircle2 className="h-4 w-4" /> Разблокировать</>}
            </button>
            {ADMIN_API_ENABLED && (
              <button type="button" onClick={() => { setResetFor(resetFor === d.id ? null : d.id); setNewPassword(''); }}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-black/10 px-3 text-sm">
                <KeyRound className="h-4 w-4" /> Новый пароль
              </button>
            )}
          </div>
          {resetFor === d.id && (
            <div className="flex gap-2">
              <input className={inputCls} type="text" autoComplete="new-password" placeholder="Новый пароль (от 8 символов)"
                value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <button type="button" disabled={newPassword.length < 8} onClick={() => void resetPassword(d.id)}
                className="h-10 rounded-xl bg-[#FCE000] px-3 text-sm font-bold disabled:opacity-50">Сохранить</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** Сайт без сервера (GitHub Pages): водителя добавляют в панели Supabase. */
function AddDriverManual() {
  return (
    <div className="rounded-3xl bg-white p-4 text-sm space-y-2">
      <div className="font-bold">Как добавить водителя</div>
      <p className="text-[#52525B]">
        Сайт размещён без сервера, поэтому водителя добавляют в панели Supabase (2 минуты):
      </p>
      <ol className="list-decimal space-y-1.5 pl-5 text-[#52525B]">
        <li>
          Supabase → <b>Authentication → Users → Add user → Create new user</b>. Email:{' '}
          <span className="font-mono-plate">996XXXXXXXXX@driver.vput.kg</span> (номер водителя с 996, без 0),
          пароль от 8 символов, галочка <b>Auto Confirm User</b>.
        </li>
        <li>
          <b>SQL Editor</b> → выполните, подставив данные водителя:
          <pre className="mt-1 overflow-x-auto rounded-xl bg-[#F7F7F8] p-2 text-xs">{`select public.admin_make_driver(
  '0700123456', 'Имя Фамилия',
  'Toyota Camry', 'Белый', '01KG123ABC',
  array['economy', 'comfort']);`}</pre>
          Тарифы: economy, together, comfort, comfort_plus, cargo, food.
        </li>
        <li>Водитель входит в приложение <b>/driver</b> по номеру телефона и паролю.</li>
      </ol>
      <p className="text-xs text-[#76767A]">
        Сменить пароль водителю: Authentication → Users → водитель → Reset password / Update user.
      </p>
    </div>
  );
}

function AddDriverForm({
  adminCall, onDone, onError,
}: {
  adminCall: (path: string, body: unknown) => Promise<unknown>;
  onDone: (text: string) => void;
  onError: (text: string) => void;
}) {
  const [f, setF] = useState({fullName: '', phone: '', password: '', carModel: '', carColor: '', plateNumber: ''});
  const [tariffs, setTariffs] = useState<TariffId[]>(['economy']);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({...f, [k]: e.target.value});

  const valid = f.fullName.trim() && f.phone.replace(/\D/g, '').length >= 9 && f.password.length >= 8
    && f.carModel.trim() && f.plateNumber.trim() && tariffs.length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    try {
      await adminCall('/api/admin/drivers', {...f, tariffIds: tariffs});
      onDone(`Водитель добавлен. Вход: ${location.origin}/driver — телефон ${f.phone} и пароль, который вы задали.`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2 rounded-3xl bg-white p-4 shadow-sm">
      <div className="grid gap-2 sm:grid-cols-2">
        <input className={inputCls} placeholder="Имя и фамилия" value={f.fullName} onChange={set('fullName')} />
        <input className={inputCls} type="tel" placeholder="Телефон (это логин)" value={f.phone} onChange={set('phone')} />
        <input className={inputCls} type="text" autoComplete="new-password" placeholder="Пароль (от 8 символов)" value={f.password} onChange={set('password')} />
        <input className={inputCls} placeholder="Госномер, например 08KG123ABC" value={f.plateNumber} onChange={set('plateNumber')} />
        <input className={inputCls} placeholder="Марка и модель" value={f.carModel} onChange={set('carModel')} />
        <input className={inputCls} placeholder="Цвет" value={f.carColor} onChange={set('carColor')} />
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        {TARIFFS.map((t) => (
          <label key={t.id} className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={tariffs.includes(t.id)}
              onChange={(e) => setTariffs(e.target.checked ? [...tariffs, t.id] : tariffs.filter((x) => x !== t.id))} />
            {TARIFF_NAMES[t.id]}
          </label>
        ))}
      </div>
      <button type="submit" disabled={!valid || busy}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#19191C] px-4 text-sm font-bold text-white disabled:opacity-50">
        <Plus className="h-4 w-4" /> {busy ? 'Создаём…' : 'Создать аккаунт водителя'}
      </button>
    </form>
  );
}
