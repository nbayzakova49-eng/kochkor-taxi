import {createClient, type SupabaseClient} from '@supabase/supabase-js';

// Эти два значения публичные по замыслу Supabase: безопасность держится на
// правилах в базе (supabase/schema.sql), а не на секретности ключа.
// Секретный ключ (secret / service_role) сюда НИКОГДА не кладите.
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_KEY as string | undefined)?.trim() || '';

/** Включены ли настоящие заказы. Без настроек сайт работает как демо. */
export const isLiveMode = Boolean(SUPABASE_URL && SUPABASE_KEY);

export type AppArea = 'passenger' | 'driver' | 'dispatcher';

const clients: Partial<Record<AppArea, SupabaseClient>> = {};

/**
 * У пассажира, водителя и диспетчера — отдельные сессии, чтобы на одном
 * телефоне вход водителя не мешал заказывать такси как пассажир.
 */
export function getSupabase(area: AppArea): SupabaseClient | null {
  if (!isLiveMode) return null;
  if (!clients[area]) {
    clients[area] = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: `vput-auth-${area}`,
      },
    });
  }
  return clients[area]!;
}

/** Водители входят по номеру телефона: превращаем его в служебный логин. */
export function driverLoginEmail(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 9 || digits.length > 15) return null;
  // 0700123456 → 996700123456
  const normalized = digits.length === 10 && digits.startsWith('0') ? `996${digits.slice(1)}` : digits;
  return `${normalized}@driver.vput.kg`;
}

/** Код ошибки из функции базы (raise exception 'код'). */
export function rpcErrorCode(error: unknown): string {
  if (!error || typeof error !== 'object') return 'unknown';
  const message = String((error as {message?: unknown}).message ?? '');
  const match = message.match(/^[a-z_]+$/);
  return match ? match[0] : message || 'unknown';
}

const RU_ERRORS: Record<string, string> = {
  not_authenticated: 'Нужно войти заново.',
  forbidden: 'Нет доступа к этому действию.',
  bad_name: 'Укажите имя.',
  bad_phone: 'Проверьте номер телефона.',
  bad_address: 'Укажите адреса подачи и назначения.',
  pickup_outside_area: 'Подача возможна только в Кочкорском районе.',
  destination_outside_area: 'Адрес назначения вне зоны обслуживания.',
  bad_tariff: 'Неверный тариф.',
  bad_preferences: 'Неверные пожелания к поездке.',
  bad_payment_type: 'Оплата картой пока недоступна. Выберите наличные или QR.',
  too_many_orders: 'Слишком много заказов за час. Попробуйте позже.',
  already_has_active_order: 'У вас уже есть активный заказ.',
  cannot_cancel: 'Этот заказ уже нельзя отменить.',
  driver_not_found: 'Водитель не найден.',
  driver_blocked: 'Аккаунт водителя заблокирован диспетчером.',
  driver_offline: 'Сначала выйдите на линию.',
  driver_busy: 'У водителя уже есть активная поездка.',
  order_taken: 'Этот заказ уже взял другой водитель.',
  bad_transition: 'Статус поездки уже изменился. Обновите страницу.',
  bad_status: 'Неверный статус.',
  cannot_release: 'От этого заказа уже нельзя отказаться.',
  cannot_assign: 'Этот заказ уже нельзя назначить.',
  bad_location: 'Неверные координаты GPS.',
  'Invalid login credentials': 'Неверный телефон или пароль.',
};

export function errorTextRu(error: unknown): string {
  const code = rpcErrorCode(error);
  return RU_ERRORS[code] ?? 'Ошибка связи. Проверьте интернет и попробуйте ещё раз.';
}
