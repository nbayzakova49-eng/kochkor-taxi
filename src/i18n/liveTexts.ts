import type {Language} from './translations';

/** Тексты для настоящих заказов (режим с базой данных). */
export interface LiveTexts {
  contactTitle: string;
  namePlaceholder: string;
  phonePlaceholder: string;
  commentPlaceholder: string;
  sending: string;
  searchingHint: string;
  waitingDriverMove: string;
  driverWillStart: string;
  callDriver: string;
  cardsUnavailable: string;
  cancelledByDriver: string;
  cancelledByDispatcher: string;
  cancelledBySystem: string;
  dismiss: string;
  errors: Record<string, string>;
  genericError: string;
}

export const LIVE_TEXTS: Record<Language, LiveTexts> = {
  ru: {
    contactTitle: 'Ваши контакты для водителя',
    namePlaceholder: 'Имя',
    phonePlaceholder: 'Телефон, например 0700 123 456',
    commentPlaceholder: 'Комментарий водителю (подъезд, ориентир)',
    sending: 'Отправляем заказ…',
    searchingHint: 'Заказ отправлен водителям. Обычно машину находят за 1–3 минуты.',
    waitingDriverMove: 'Водитель едет к вам',
    driverWillStart: 'Садитесь в машину — водитель начнёт поездку',
    callDriver: 'Позвонить',
    cardsUnavailable: 'Оплата картой скоро появится. Сейчас — наличными или по QR водителю.',
    cancelledByDriver: 'Водитель отменил заказ.',
    cancelledByDispatcher: 'Диспетчер отменил заказ. Если это ошибка — позвоните нам.',
    cancelledBySystem: 'Машину не удалось найти за 30 минут. Попробуйте заказать ещё раз.',
    dismiss: 'Понятно',
    errors: {
      bad_name: 'Укажите ваше имя.',
      bad_phone: 'Проверьте номер телефона.',
      pickup_outside_area: 'Подача возможна только в Кочкорском районе.',
      destination_outside_area: 'Адрес назначения вне зоны обслуживания.',
      bad_payment_type: 'Оплата картой пока недоступна. Выберите наличные или QR.',
      too_many_orders: 'Слишком много заказов за час. Попробуйте позже.',
      already_has_active_order: 'У вас уже есть активный заказ.',
      cannot_cancel: 'Этот заказ уже нельзя отменить.',
    },
    genericError: 'Не удалось связаться с сервером. Проверьте интернет и попробуйте ещё раз.',
  },
  ky: {
    contactTitle: 'Айдоочу үчүн байланышыңыз',
    namePlaceholder: 'Атыңыз',
    phonePlaceholder: 'Телефон, мисалы 0700 123 456',
    commentPlaceholder: 'Айдоочуга комментарий (подъезд, белги)',
    sending: 'Заказ жөнөтүлүүдө…',
    searchingHint: 'Заказ айдоочуларга жөнөтүлдү. Адатта унаа 1–3 мүнөттө табылат.',
    waitingDriverMove: 'Айдоочу сизге келе жатат',
    driverWillStart: 'Унаага отуруңуз — айдоочу сапарды баштайт',
    callDriver: 'Чалуу',
    cardsUnavailable: 'Карта менен төлөө жакында болот. Азыр — накталай же QR аркылуу айдоочуга.',
    cancelledByDriver: 'Айдоочу заказды жокко чыгарды.',
    cancelledByDispatcher: 'Диспетчер заказды жокко чыгарды. Ката болсо — бизге чалыңыз.',
    cancelledBySystem: '30 мүнөттө унаа табылган жок. Кайра заказ кылып көрүңүз.',
    dismiss: 'Түшүнүктүү',
    errors: {
      bad_name: 'Атыңызды жазыңыз.',
      bad_phone: 'Телефон номерин текшериңиз.',
      pickup_outside_area: 'Унаа Кочкор району боюнча гана келет.',
      destination_outside_area: 'Барчу дарек тейлөө аймагынан тышкары.',
      bad_payment_type: 'Карта менен төлөө азырынча жок. Накталай же QR тандаңыз.',
      too_many_orders: 'Бир саатта өтө көп заказ. Кийинчерээк аракет кылыңыз.',
      already_has_active_order: 'Сизде активдүү заказ бар.',
      cannot_cancel: 'Бул заказды эми жокко чыгарууга болбойт.',
    },
    genericError: 'Сервер менен байланыш жок. Интернетти текшерип, кайра аракет кылыңыз.',
  },
  en: {
    contactTitle: 'Your contact details for the driver',
    namePlaceholder: 'Name',
    phonePlaceholder: 'Phone, e.g. 0700 123 456',
    commentPlaceholder: 'Note for the driver (entrance, landmark)',
    sending: 'Sending your order…',
    searchingHint: 'Your order was sent to drivers. A car is usually found within 1–3 minutes.',
    waitingDriverMove: 'Your driver is on the way',
    driverWillStart: 'Get in — the driver will start the trip',
    callDriver: 'Call',
    cardsUnavailable: 'Card payments are coming soon. For now, pay the driver in cash or by QR.',
    cancelledByDriver: 'The driver cancelled the order.',
    cancelledByDispatcher: 'The dispatcher cancelled the order. If this is a mistake, please call us.',
    cancelledBySystem: 'No car was found within 30 minutes. Please try ordering again.',
    dismiss: 'OK',
    errors: {
      bad_name: 'Please enter your name.',
      bad_phone: 'Please check your phone number.',
      pickup_outside_area: 'Pickup is only available in Kochkor district.',
      destination_outside_area: 'The destination is outside our service area.',
      bad_payment_type: 'Card payment is not available yet. Choose cash or QR.',
      too_many_orders: 'Too many orders in the last hour. Please try later.',
      already_has_active_order: 'You already have an active order.',
      cannot_cancel: 'This order can no longer be cancelled.',
    },
    genericError: 'Could not reach the server. Check your connection and try again.',
  },
};
