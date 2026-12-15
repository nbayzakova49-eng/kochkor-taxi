/**
 * Контакты диспетчерской службы.
 * Задаются при сборке через переменные окружения (файл .env.local):
 *   VITE_WHATSAPP_NUMBER=996700123456   — номер WhatsApp диспетчера, только цифры с кодом страны
 *   VITE_DISPATCH_PHONE=+996 700 123 456 — номер для звонка (если не указан, берётся номер WhatsApp)
 */
/** Номер диспетчера по умолчанию: 0772 244 459 */
const DEFAULT_WHATSAPP = '996772244459';
const DEFAULT_PHONE = '+996 772 244 459';

const rawWhatsapp =
  (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || DEFAULT_WHATSAPP;

export const DISPATCH_WHATSAPP = rawWhatsapp.replace(/\D/g, '');

export const DISPATCH_PHONE =
  ((import.meta.env.VITE_DISPATCH_PHONE as string | undefined) ?? '').trim() ||
  (DISPATCH_WHATSAPP === DEFAULT_WHATSAPP
    ? DEFAULT_PHONE
    : DISPATCH_WHATSAPP
      ? `+${DISPATCH_WHATSAPP}`
      : '');

export function buildWhatsappUrl(text: string): string {
  return `https://wa.me/${DISPATCH_WHATSAPP}?text=${encodeURIComponent(text)}`;
}

/** Доля службы (организации) с каждого заказа, в процентах. Остальное получает водитель. */
export const ORG_COMMISSION_PERCENT = 20;

export function splitFare(total: number): {org: number; driver: number} {
  const org = Math.round((total * ORG_COMMISSION_PERCENT) / 100);
  return {org, driver: total - org};
}

/**
 * Чат-бот работает только вместе с сервером (server.ts).
 * На статическом хостинге (GitHub Pages) собираем с VITE_DISABLE_CHAT=true — кнопка чат-бота скрывается.
 */
export const CHAT_ENABLED = import.meta.env.VITE_DISABLE_CHAT !== 'true';
