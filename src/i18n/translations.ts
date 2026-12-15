import type {
  CashChangeOption,
  PaymentSelection,
  TariffId,
} from '../types/taxi';

export type Language = 'ky' | 'ru' | 'en';

export const STORAGE_LANG_KEY = 'vput_kg_language_v1';

export function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    if (saved === 'ky' || saved === 'ru' || saved === 'en') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'ru';
}

export function getLocaleCode(lang: Language): string {
  if (lang === 'ky') return 'ky-KG';
  if (lang === 'en') return 'en-US';
  return 'ru-RU';
}

export function formatSom(amount: number, lang: Language): string {
  const formatted = amount.toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU');
  if (lang === 'en') return `${formatted} KGS`;
  return `${formatted} сом`;
}

export function formatDistance(meters: number, lang: Language): string {
  if (meters < 1000) {
    const rounded = Math.max(50, Math.round(meters / 10) * 10);
    return lang === 'en' ? `${rounded} m` : `${rounded} м`;
  }
  const km = (meters / 1000).toFixed(1);
  if (lang === 'en') return `${km} km`;
  return `${km.replace('.', ',')} км`;
}

export function formatDuration(millis: number, lang: Language): string {
  const mins = Math.max(1, Math.round(millis / 60000));
  if (lang === 'ky') return `${mins} мүн`;
  if (lang === 'en') return `${mins} min`;
  return `${mins} мин`;
}

export function formatPaymentSummary(
  selection: PaymentSelection,
  lang: Language
): string {
  const t = TRANSLATIONS[lang];
  if (selection.type === 'cash') {
    const ch = selection.cashChange ?? 'exact';
    if (ch === '500') return t.paymentSummary.cash500;
    if (ch === '1000') return t.paymentSummary.cash1000;
    if (ch === '2000') return t.paymentSummary.cash2000;
    return t.paymentSummary.cashExact;
  }
  if (selection.type === 'qr') {
    return t.paymentSummary.qr;
  }
  return t.paymentSummary.cardFallback;
}

export interface SiteTranslation {
  langShort: string;
  langName: string;
  docTitle: string;
  brandName: string;
  nav: {
    ariaLabel: string;
    booking: string;
    tariffs: string;
    routes: string;
    payments: string;
    myRides: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
  };
  booking: {
    title: string;
    pickupPlaceholder: string;
    destPlaceholder: string;
    defaultPickupLabel: string;
    defaultPickupAddress: string;
    gpsLabel: string;
    swapTitle: string;
    quickDistrictLabel: string;
    calculatingRoute: string;
    retry: string;
    chooseTariff: string;
    preferencesBtn: string;
    fromPricePrefix: string;
    seatsUnit: string;
    perSeatUnit: string;
    minUnit: string;
    changePayment: string;
    enterDestinationBtn: string;
    calculatingBtn: string;
    orderBtnPrefix: string;
  };
  searching: {
    title: string;
    tariffLabel: string;
    cancelBtn: string;
  };
  approaching: {
    arrivedTitle: string;
    arrivingPrefix: string;
    arrivedHint: string;
    distancePrefix: string;
    tripsCountUnit: string;
    chatDriverAria: string;
    callDriverAria: string;
    driverPhonePrefix: string;
    hidePhoneAria: string;
    paymentPrefix: string;
    speedUp: string;
    spedUp: string;
    boardCarBtn: string;
    cancelOrderBtn: string;
  };
  inProgress: {
    titlePrefix: string;
    remainingPrefix: string;
    toPrefix: string;
    accelerate: string;
    changeShort: string;
  };
  completed: {
    title: string;
    cashTitle: string;
    cashDuePrefix: string;
    confirmCashBtn: string;
    cashConfirmed: string;
    cashlessDone: string;
    rateTripPrefix: string;
    starAriaPrefix: string;
    tipTitle: string;
    noTip: string;
    doneBtn: string;
  };
  highlights: Array<{title: string; subtitle: string}>;
  tariffsSection: {
    title: string;
    subtitle: string;
    fromPrefix: string;
    baseLabel: string;
    perKmLabel: string;
    perMinLabel: string;
    perKmUnit: string;
    perMinUnit: string;
    choosePrefix: string;
  };
  routesSection: {
    title: string;
    subtitle: string;
    loading: string;
    stepsTitle: string;
    steps: Array<{stepLabel: string; title: string; body: string}>;
    ctaBtn: string;
  };
  paymentsSection: {
    title: string;
    subtitle: string;
    cashTitle: string;
    cashDesc: string;
    cashBtn: string;
    cardTitle: string;
    cardDesc: string;
    cardBtn: string;
  };
  footer: {
    subtitle: string;
    booking: string;
    tariffs: string;
    routes: string;
    history: string;
    chatbot: string;
  };
  addressInput: {
    pointA: string;
    pointB: string;
    pickupAria: string;
    destAria: string;
    clearAria: string;
    locateTitle: string;
    pickOnMapCancel: string;
    pickOnMapTitle: string;
    mapBtn: string;
    searching: string;
    suggestionsError: string;
    coordsNotFound: string;
    coordsFetchError: string;
    retry: string;
    districtPlacesTitle: string;
  };
  map: {
    pointA: string;
    pointB: string;
    fromBadge: string;
    toBadge: string;
    selectDestHint: string;
    pickOnMapShort: string;
    cancelPickShort: string;
    pickedPointPrefix: string;
    pickedOnMapAddress: string;
    pickBannerPrefix: string;
    pickBannerA: string;
    pickBannerB: string;
    districtOverviewTitle: string;
    myLocationTitle: string;
    fitRouteTitle: string;
    followOnTitle: string;
    followOffTitle: string;
  };
  whatsappOrder: {
    nameLabel: string;
    namePlaceholder: string;
    phoneLabel: string;
    phonePlaceholder: string;
    phoneError: string;
    notConfigured: string;
    orderBtnPrefix: string;
    hint: string;
    sentTitle: string;
    sentText: string;
    resendBtn: string;
    callBtn: string;
    newOrderBtn: string;
    msgTitle: string;
    msgFrom: string;
    msgTo: string;
    msgTariff: string;
    msgPrice: string;
    msgDistance: string;
    msgPrefs: string;
    msgPayment: string;
    msgName: string;
    msgPhone: string;
    msgMapPoint: string;
    commentLabel: string;
    commentPlaceholderRide: string;
    commentPlaceholderCargo: string;
    commentPlaceholderFood: string;
    msgComment: string;
    splitTitle: string;
    splitOrg: string;
    splitDriver: string;
    msgSplit: string;
  };
  paymentModal: {
    title: string;
    cardTitle: string;
    cardSubtitle: string;
    closeAria: string;
    cashlessSection: string;
    autoDebitPrefix: string;
    deleteCardAriaPrefix: string;
    qrTitle: string;
    qrSubtitle: string;
    addCardBtn: string;
    newCardTitle: string;
    cancel: string;
    expiryPlaceholder: string;
    errCardNumber: string;
    errExpiry: string;
    errCvc: string;
    saveCardBtn: string;
    cashSection: string;
    cashDriverTitle: string;
    cashDriverSubtitle: string;
    prepareChange: string;
    doneBtn: string;
    changeOptions: Record<CashChangeOption, string>;
  };
  paymentSummary: {
    cashExact: string;
    cash500: string;
    cash1000: string;
    cash2000: string;
    qr: string;
    cardFallback: string;
  };
  driverChat: {
    ariaLabel: string;
    closeAria: string;
    inputPlaceholder: string;
    sendAria: string;
    quickReplies: string[];
    welcomeTemplate: (carColor: string, carModel: string, plate: string) => string;
    autoReplies: string[];
  };
  historyDrawer: {
    title: string;
    closeAria: string;
    emptyTitle: string;
    emptyBody: string;
    repeatBtn: string;
  };
  routesErrors: {
    noRoute: string;
    failedRoute: string;
    defaultPlaceLabel: string;
    defaultDistrictAddress: string;
    nearbyLabel: string;
  };
  tariffs: Record<
    TariffId,
    {
      name: string;
      subtitle: string;
      carModels: string[];
    }
  >;
  preferences: Record<string, string>;
  ratingTags: string[];
}

export const TRANSLATIONS: Record<Language, SiteTranslation> = {
  ky: {
    langShort: 'Кыр',
    langName: 'Кыргызча',
    docTitle: 'Жолго — Кочкор районундагы онлайн такси',
    brandName: 'Жолго',
    nav: {
      ariaLabel: 'Негизги навигация',
      booking: 'Онлайн буйрутма',
      tariffs: 'Тарифтер',
      routes: 'Багыттар',
      payments: 'Төлөм',
      myRides: 'Менин сапарларым',
    },
    hero: {
      eyebrow: 'Кочкор району · Нарын облусу · Сом менен төлөм',
      title: 'Кочкор району боюнча онлайн такси чакыруу',
      subtitle:
        "Алуу жана баруу даректерин белгилеп, баасын сом менен салыштырыңыз — буйрутма WhatsApp аркылуу диспетчерге түз жөнөтүлөт. Такси, жүк такси жана тамак жеткирүү.",
    },
    booking: {
      title: 'Сапарды тариздөө',
      pickupPlaceholder: 'Кайдан алып кетели?',
      destPlaceholder: 'Кайда барабыз? (айыл, көчө, багыт)',
      defaultPickupLabel: 'Кочкор а., борбор',
      defaultPickupAddress: 'Кочкор району, Нарын облусу',
      gpsLabel: 'Менин турган жерим',
      swapTitle: 'Даректерди алмаштыруу',
      quickDistrictLabel: 'Кочкор району боюнча тез тандоо',
      calculatingRoute: 'Маршрут түзүлүп, сом менен баа эсептелүүдө...',
      retry: 'Кайталоо',
      chooseTariff: 'Тарифти тандаңыз',
      preferencesBtn: 'Каалоолор',
      fromPricePrefix: 'баштап',
      seatsUnit: 'орун',
      perSeatUnit: 'бир орун',
      minUnit: 'мүн',
      changePayment: 'Өзгөртүү',
      enterDestinationBtn: 'Бара турган даректи көрсөтүңүз',
      calculatingBtn: 'Баасы эсептелүүдө...',
      orderBtnPrefix: 'Чакыруу',
    },
    searching: {
      title: 'Жакынкы унааны издөө',
      tariffLabel: 'Тариф',
      cancelBtn: 'Издөөнү токтотуу',
    },
    approaching: {
      arrivedTitle: 'Айдоочу сизди күтүп турат',
      arrivingPrefix: 'Келет:',
      arrivedHint: 'Акысыз күтүү 3 мүн · А чекитине чыгыңыз',
      distancePrefix: 'Келүүгө',
      tripsCountUnit: 'сапар',
      chatDriverAria: 'Айдоочу менен чат',
      callDriverAria: 'Айдоочуга чалуу',
      driverPhonePrefix: 'Айдоочунун номери:',
      hidePhoneAria: 'Номерди жашыруу',
      paymentPrefix: 'Төлөм:',
      speedUp: 'Келүүнү тездетүү',
      spedUp: 'Тездетилди (x3)',
      boardCarBtn: 'Мен унаадамын · Кеттик',
      cancelOrderBtn: 'Буйрутманы жокко чыгаруу',
    },
    inProgress: {
      titlePrefix: 'Жолдо',
      remainingPrefix: 'Калды',
      toPrefix: 'багыты:',
      accelerate: 'Тездетүү',
      changeShort: 'Өзгөртүү',
    },
    completed: {
      title: 'Сапар аяктады',
      cashTitle: 'Айдоочуга накталай төлөө',
      cashDuePrefix: 'Төлөөгө',
      confirmCashBtn: 'Накталай төлөмдү ырастоо',
      cashConfirmed: 'Накталай төлөм ырасталды',
      cashlessDone: 'Накталай эмес төлөндү',
      rateTripPrefix: 'Сапарга баа бериңиз:',
      starAriaPrefix: 'Баа',
      tipTitle: 'Айдоочуга ыраазычылык (чай пул)',
      noTip: 'Жок',
      doneBtn: 'Даяр',
    },
    highlights: [
      {title: "90 сомдон", subtitle: "Кочкор айылы ичиндеги эң төмөнкү баа"},
      {title: "WhatsApp", subtitle: "Буйрутма диспетчерге бир баскыч менен"},
      {title: "6 кызмат", subtitle: "Такси, «Бирге», жүк такси, тамак жеткирүү"},
      {title: "Нак жана карта", subtitle: "Сом, Элкарт, Visa жана QR төлөм"},
    ],
    tariffsSection: {
      title: "Тарифтер жана кызматтар",
      subtitle:
        'Баа километрге жана жолдогу убакытка жараша сом менен ачык эсептелет. Кочкордун борборундагы иштерден тартып коңшу айылдарга чейин ылайыктуу унааны тандаңыз.',
      fromPrefix: 'баштап',
      baseLabel: 'Унааны берүү',
      perKmLabel: 'Жол боюнча',
      perMinLabel: 'Жол убактысы',
      perKmUnit: 'сом/км',
      perMinUnit: 'сом/мүн',
      choosePrefix: 'Тандоо:',
    },
    routesSection: {
      title: 'Кочкор району боюнча багыттар',
      subtitle:
        'Кайсы гана айылды же багытты басып, алуу чекитинен так маршрутту түзүңүз жана сом менен баасын дароо көрүңүз.',
      loading: 'Кочкор районунун негизги багыттары жүктөлүүдө...',
      stepsTitle: 'Сайт аркылуу буйрутма кантип өтөт',
      steps: [
        {
          stepLabel: '01. Картадагы чекиттер',
          title: 'Дарек жазыңыз же картаны басып чекит тандаңыз',
          body: 'Сайт Кочкор району боюнча унаа жолун автоматтык түрдө түзүп, сом менен так баасын эсептеп берет.',
        },
        {
          stepLabel: "02. WhatsApp аркылуу буйрутма",
          title: "Даяр билдирүүнү диспетчерге жөнөтүңүз",
          body: "Атыңызды жана телефонуңузду жазып, «WhatsApp аркылуу буйрутма» баскычын басыңыз. Диспетчер буйрутманы ырастап, унаанын маркасын жана номерин билдирет.",
        },
        {
          stepLabel: '03. Ачык эсептешүү',
          title: 'Накталай же накталай эмес төлөңүз',
          body: 'Накталай сом (кайтарым тандоосу менен), Элкарт жана Visa карталары, ошондой эле MBank / Элсом QR которуулары кабыл алынат.',
        },
      ],
      ctaBtn: 'Такси чакырууга өтүү',
    },
    paymentsSection: {
      title: 'Накталай жана накталай эмес төлөм',
      subtitle:
        "Ыңгайлуу төлөм ыкмасын буйрутмада белгилеңиз. Ар бир буйрутманын 20% кызматка, 80% айдоочуга түшөт.",
      cashTitle: 'Накталай сом менен',
      cashDesc:
        'Жеткенден кийин айдоочуга төлөңүз. Айдоочу майда акча даярдап алышы үчүн 500, 1 000 же 2 000 сомдон кайтарым керектигин алдын ала белгилеңиз.',
      cashBtn: 'Накталайды тандоо',
      cardTitle: 'Элкарт, Visa же QR аркылуу',
      cardDesc:
        "Элкарт, Visa же Mastercard картасы менен айдоочуга (терминал же которуу) же сапар аяктаганда MBank жана Элсом QR-коду менен төлөңүз.",
      cardBtn: "Карта же QR тандоо",
    },
    footer: {
      subtitle:
        'Онлайн такси кызматы · Кочкор району, Нарын облусу · Баалар сом (KGS) менен',
      booking: 'Онлайн буйрутма',
      tariffs: 'Тарифтер',
      routes: 'Багыттар',
      history: 'Сапар тарыхы',
      chatbot: 'Чат-бот (Кыр / Рус / Eng)',
    },
    addressInput: {
      pointA: 'А',
      pointB: 'Б',
      pickupAria: 'Алуу дареги',
      destAria: 'Баруу дареги',
      clearAria: 'Даректи тазалоо',
      locateTitle: 'Менин турган жеримди аныктоо',
      pickOnMapCancel: 'Картадан тандоону жокко чыгаруу',
      pickOnMapTitle: 'Картадан белгилөө',
      mapBtn: 'Карта',
      searching: 'Даректер изделүүдө...',
      suggestionsError: 'Сунуштарды жүктөө мүмкүн болгон жок.',
      coordsNotFound: 'Жердин координаттары табылган жок.',
      coordsFetchError: 'Даректин координаттарын алуу мүмкүн болгон жок.',
      retry: 'Кайталоо',
      districtPlacesTitle: 'Кочкор районунун калктуу конуштары',
    },
    map: {
      pointA: 'А',
      pointB: 'Б',
      fromBadge: 'Кайдан',
      toBadge: 'Кайда',
      selectDestHint: 'Картадан же чекитти басып тандаңыз',
      pickOnMapShort: 'Картадан',
      cancelPickShort: 'Токтотуу',
      pickedPointPrefix: 'Чекит',
      pickedOnMapAddress: 'Картадан тандалды',
      pickBannerPrefix: 'Тандоо үчүн картаны басыңыз:',
      pickBannerA: 'алуу чекити (А)',
      pickBannerB: 'баруу чекити (Б)',
      districtOverviewTitle: 'Кочкор районунун жалпы көрүнүшү',
      myLocationTitle: 'Менин турган жерим',
      fitRouteTitle: 'Маршрутту толук көрсөтүү',
      followOnTitle: 'Унааны ээрчүүнү өчүрүү',
      followOffTitle: 'Унааны ээрчүү',
    },
    whatsappOrder: {
      nameLabel: "Атыңыз",
      namePlaceholder: "Мисалы, Айбек",
      phoneLabel: "Телефонуңуз",
      phonePlaceholder: "+996 ___ ___ ___",
      phoneError: "Диспетчер сизге чала алышы үчүн телефон номериңизди жазыңыз",
      notConfigured: "Диспетчердин WhatsApp номери жөндөлгөн эмес",
      orderBtnPrefix: "WhatsApp аркылуу буйрутма",
      hint: "WhatsApp даяр билдирүү менен ачылат — «Жөнөтүү» баскычын басыңыз.",
      sentTitle: "Билдирүү жөнөтүүгө даяр",
      sentText: "WhatsAppта «Жөнөтүү» баскычын басыңыз. Диспетчер буйрутманы ырастап, унаанын маркасын жана номерин билдирет.",
      resendBtn: "WhatsAppты кайра ачуу",
      callBtn: "Диспетчерге чалуу",
      newOrderBtn: "Жаңы буйрутма",
      msgTitle: "Жаңы буйрутма",
      msgFrom: "Кайдан",
      msgTo: "Кайда",
      msgTariff: "Тариф",
      msgPrice: "Болжолдуу баасы",
      msgDistance: "Аралык",
      msgPrefs: "Каалоолор",
      msgPayment: "Төлөм",
      msgName: "Аты",
      msgPhone: "Телефон",
      msgMapPoint: "картада",
      commentLabel: "Комментарий",
      commentPlaceholderRide: "Подъезд, ориентир, жүргүнчүлөрдүн саны…",
      commentPlaceholderCargo: "Эмне ташылат, болжолдуу салмагы, жүктөгүчтөр керекпи…",
      commentPlaceholderFood: "Кайсы кафеден, эмне буйрутма кылуу керек…",
      msgComment: "Комментарий",
      splitTitle: "Төлөмдүн бөлүнүшү",
      splitOrg: "Кызматка (20%)",
      splitDriver: "Айдоочуга (80%)",
      msgSplit: "Бөлүштүрүү",
    },
    paymentModal: {
      title: 'Төлөм ыкмасы',
      cardTitle: "Банк картасы менен айдоочуга",
      cardSubtitle: "Элкарт, Visa, Mastercard — терминал же которуу",
      closeAria: 'Жабуу',
      cashlessSection: 'Накталай эмес төлөм',
      autoDebitPrefix: 'Автоматтык эсептен чыгаруу · чейин',
      deleteCardAriaPrefix: 'Картаны өчүрүү',
      qrTitle: 'MBank / Элсом (QR-код)',
      qrSubtitle: 'Сапардын аягында QR-код аркылуу которуу',
      addCardBtn: 'Элкарт / Visa картасын байлоо',
      newCardTitle: 'Жаңы банк картасы',
      cancel: 'Жокко чыгаруу',
      expiryPlaceholder: 'АА/ЖЖ',
      errCardNumber: 'Карта номеринин 16 санын киргизиңиз',
      errExpiry: 'Мөөнөтүн АА/ЖЖ форматында жазыңыз',
      errCvc: '3 орундуу CVC кодун киргизиңиз',
      saveCardBtn: 'Сактоо жана тандоо',
      cashSection: 'Накталай төлөм (сом)',
      cashDriverTitle: 'Айдоочуга накталай',
      cashDriverSubtitle: 'Сапар бүткөндө сом менен төлөө',
      prepareChange: 'Кайтарым даярдоо:',
      doneBtn: 'Даяр',
      changeOptions: {
        exact: 'Кайтарымсыз',
        '500': '500 сомдон кайтарым',
        '1000': '1 000 сомдон кайтарым',
        '2000': '2 000 сомдон кайтарым',
      },
    },
    paymentSummary: {
      cashExact: 'Айдоочуга накталай',
      cash500: 'Накталай (500 сомдон кайтарым)',
      cash1000: 'Накталай (1 000 сомдон кайтарым)',
      cash2000: 'Накталай (2 000 сомдон кайтарым)',
      qr: 'MBank / Элсом (QR)',
      cardFallback: 'Банк картасы',
    },
    driverChat: {
      ariaLabel: 'Айдоочу менен чат',
      closeAria: 'Чатты жабуу',
      inputPlaceholder: 'Айдоочуга жазуу...',
      sendAria: 'Билдирүү жөнөтүү',
      quickReplies: [
        'Азыр чыгып жатам',
        'Шлагбаумдун жанында күтүңүз',
        '2 мүнөттө болом',
        'Негизги кире бериште күтөм',
      ],
      welcomeTemplate: (carColor, carModel, plate) =>
        `Саламатсызбы! Сизге ${carColor} ${carModel} (${plate}) унаасы менен бара жатам.`,
      autoReplies: [
        'Жакшы, түшүндүм! Азыр жетип калам.',
        'Макул, рахмат! Жакындап калдым.',
        'Картадан көрүп турам, бир нече мүнөттө жетем.',
      ],
    },
    historyDrawer: {
      title: 'Сапар тарыхы',
      closeAria: 'Тарыхты жабуу',
      emptyTitle: 'Азырынча сапарлар жок',
      emptyBody:
        'Биринчи сапар аяктагандан кийин бул жерде маршрут, дүмүрчөк жана төлөм маалыматы пайда болот.',
      repeatBtn: 'Кайталоо',
    },
    routesErrors: {
      noRoute: 'Белгиленген чекиттердин ортосунда маршрут түзүлгөн жок.',
      failedRoute: 'Маршрутту эсептөөдө ката кетти. Башка чекит тандап көрүңүз.',
      defaultPlaceLabel: 'Калктуу конуш',
      defaultDistrictAddress: 'Кочкор району',
      nearbyLabel: 'Жакынкы жер',
    },
    tariffs: {
      economy: {
        name: 'Эконом',
        subtitle: 'Кочкор району боюнча тез келүү',
        carModels: ['Ак Honda Fit', 'Күмүш Toyota Passo', 'Ак Daewoo Nexia'],
      },
      together: {
        name: "Бирге",
        subtitle: "Башка жүргүнчүлөр менен жолдош сапар — бир орун үчүн баа",
        carModels: ["Жолдош унаа"],
      },
      comfort: {
        name: 'Комфорт',
        subtitle: 'Айылдар аралык сапарлар үчүн кенен салон',
        carModels: ['Ак Toyota Camry', 'Боз Hyundai Sonata', 'Ак Kia K5'],
      },
      comfort_plus: {
        name: 'Комфорт+',
        subtitle: 'Тынч жүрүш, кубаттоо жана жолдогу ыңгайлуулук',
        carModels: [
          'Күмүш Toyota Camry 70',
          'Боз Lexus ES',
          'Күңүрт боз Kia Sportage',
        ],
      },
      cargo: {
        name: "Жүк такси",
        subtitle: "Портер, Газель — көчүү, курулуш материалдары, эмерек",
        carModels: ["Hyundai Porter", "ГАЗель", "Kia Bongo"],
      },
      food: {
        name: "Тамак жеткирүү",
        subtitle: "Кочкордогу кафе жана дүкөндөрдөн эшигиңизге чейин",
        carModels: ["Жеңил унаадагы курьер"],
      },
    },
    preferences: {
      child_seat: 'Балдар отургучу (9–36 кг)',
      pet: 'Жаныбар алып жүрүү',
      ac: 'Кондиционер',
      silent: 'Унчукпаган айдоочу',
      trunk: 'Бош багажник',
    },
    ratingTags: [
      'Сылык айдоочу',
      'Таза салон',
      'Жумшак айдоо',
      'Районду жакшы билет',
    ],
  },

  ru: {
    langShort: 'Рус',
    langName: 'Русский',
    docTitle: 'В путь — Заказ такси по Кочкорскому району',
    brandName: 'В путь',
    nav: {
      ariaLabel: 'Основная навигация',
      booking: 'Заказ онлайн',
      tariffs: 'Тарифы',
      routes: 'Маршруты',
      payments: 'Оплата',
      myRides: 'Мои поездки',
    },
    hero: {
      eyebrow: 'Кочкорский район · Нарынская область · Оплата в сомах',
      title: 'Онлайн-заказ такси по Кочкорскому району',
      subtitle:
        "Укажите адреса, сравните цены в сомах — заказ уходит диспетчеру в WhatsApp в один клик. Такси, грузотакси и доставка еды.",
    },
    booking: {
      title: 'Оформление поездки',
      pickupPlaceholder: 'Откуда вас забрать?',
      destPlaceholder: 'Куда едем? (село, улица, ориентир)',
      defaultPickupLabel: 'с. Кочкор, центр',
      defaultPickupAddress: 'Кочкорский район, Нарынская область',
      gpsLabel: 'Моё местоположение',
      swapTitle: 'Поменять адреса местами',
      quickDistrictLabel: 'Быстрый выбор по Кочкорскому району',
      calculatingRoute: 'Строим маршрут и рассчитываем цену в сомах...',
      retry: 'Повторить',
      chooseTariff: 'Выберите тариф',
      preferencesBtn: 'Пожелания',
      fromPricePrefix: 'от',
      seatsUnit: 'мест',
      perSeatUnit: 'за место',
      minUnit: 'мин',
      changePayment: 'Изменить',
      enterDestinationBtn: 'Укажите пункт назначения',
      calculatingBtn: 'Считаем стоимость...',
      orderBtnPrefix: 'Заказать',
    },
    searching: {
      title: 'Поиск машины рядом',
      tariffLabel: 'Тариф',
      cancelBtn: 'Отменить поиск',
    },
    approaching: {
      arrivedTitle: 'Водитель ожидает вас',
      arrivingPrefix: 'Приедет через',
      arrivedHint: 'Бесплатное ожидание 3 мин · Выходите к точке А',
      distancePrefix: 'До подачи',
      tripsCountUnit: 'поездок',
      chatDriverAria: 'Чат с водителем',
      callDriverAria: 'Позвонить водителю',
      driverPhonePrefix: 'Номер водителя:',
      hidePhoneAria: 'Скрыть номер',
      paymentPrefix: 'Оплата:',
      speedUp: 'Ускорить подачу',
      spedUp: 'Ускорено (x3)',
      boardCarBtn: 'Я в машине · Поехали',
      cancelOrderBtn: 'Отменить заказ',
    },
    inProgress: {
      titlePrefix: 'В пути',
      remainingPrefix: 'Осталось',
      toPrefix: 'до',
      accelerate: 'Ускорить',
      changeShort: 'Изменить',
    },
    completed: {
      title: 'Поездка завершена',
      cashTitle: 'Оплата наличными водителю',
      cashDuePrefix: 'К оплате',
      confirmCashBtn: 'Подтвердить оплату наличными',
      cashConfirmed: 'Оплата наличными подтверждена',
      cashlessDone: 'Оплачено безналично',
      rateTripPrefix: 'Оцените поездку с',
      starAriaPrefix: 'Оценка',
      tipTitle: 'Чаевые водителю',
      noTip: 'Без',
      doneBtn: 'Готово',
    },
    highlights: [
      {title: "от 90 сом", subtitle: "Минимальная поездка по с. Кочкор"},
      {title: "WhatsApp", subtitle: "Заказ диспетчеру в один клик"},
      {title: "6 услуг", subtitle: "Такси, «Вместе», грузотакси, доставка еды"},
      {title: "Нал и безнал", subtitle: "Сомы, Элкарт, Visa и QR-оплата"},
    ],
    tariffsSection: {
      title: "Тарифы и услуги",
      subtitle:
        'Стоимость рассчитывается прозрачно по километражу и времени поездки в сомах. Вы можете выбрать класс авто под любые задачи — от дел в центре Кочкора до выезда в соседние сёла.',
      fromPrefix: 'от',
      baseLabel: 'Подача автомобиля',
      perKmLabel: 'По трассе и селу',
      perMinLabel: 'Время в пути',
      perKmUnit: 'сом/км',
      perMinUnit: 'сом/мин',
      choosePrefix: 'Выбрать',
    },
    routesSection: {
      title: 'Направления по Кочкорскому району',
      subtitle:
        'Нажмите на любой населённый пункт или ориентир, чтобы сразу проложить маршрут от точки подачи и увидеть точную цену в сомах.',
      loading: 'Загружаем актуальные ориентиры Кочкорского района...',
      stepsTitle: 'Как проходит заказ на сайте',
      steps: [
        {
          stepLabel: '01. Точки на карте',
          title: 'Укажите адрес или выберите точку кликом по карте',
          body: 'Сайт автоматически строит дорожный маршрут по Кочкорскому району и рассчитывает стоимость в сомах.',
        },
        {
          stepLabel: "02. Заказ через WhatsApp",
          title: "Отправьте готовую заявку диспетчеру",
          body: "Укажите имя и телефон и нажмите «Заказать в WhatsApp». Диспетчер подтвердит заказ и сообщит марку и номер машины.",
        },
        {
          stepLabel: '03. Прозрачный расчёт',
          title: 'Оплатите наличными или безналично',
          body: 'Поддерживаются наличные сомы с выбором сдачи, карты Элкарт и Visa, а также переводы по QR (MBank / Элсом).',
        },
      ],
      ctaBtn: 'Перейти к заказу такси',
    },
    paymentsSection: {
      title: 'Оплата наличными и безналично',
      subtitle:
        "Укажите удобный способ оплаты в заказе. С каждого заказа 20% получает служба, 80% — водитель.",
      cashTitle: 'Наличными в сомах',
      cashDesc:
        'Оплачивайте поездку водителю после прибытия. Заранее укажите, с какой купюры понадобится сдача — 500, 1 000 или 2 000 сом, чтобы водитель подготовил размен.',
      cashBtn: 'Выбрать наличные',
      cardTitle: 'Картой Элкарт, Visa или по QR',
      cardDesc:
        "Оплатите водителю картой Элкарт, Visa или Mastercard (терминал или перевод) либо по QR-коду через MBank и Элсом по завершении маршрута.",
      cardBtn: "Выбрать карту или QR",
    },
    footer: {
      subtitle:
        'Веб-сервис заказа такси · Кочкорский район, Нарынская область · Тарифы в сомах (KGS)',
      booking: 'Заказ онлайн',
      tariffs: 'Тарифы',
      routes: 'Направления',
      history: 'История поездок',
      chatbot: 'Чат-бот (Кыр / Рус / Eng)',
    },
    addressInput: {
      pointA: 'А',
      pointB: 'Б',
      pickupAria: 'Адрес подачи',
      destAria: 'Адрес назначения',
      clearAria: 'Очистить адрес',
      locateTitle: 'Определить моё местоположение',
      pickOnMapCancel: 'Отменить выбор на карте',
      pickOnMapTitle: 'Указать на карте',
      mapBtn: 'Карта',
      searching: 'Поиск адресов...',
      suggestionsError: 'Не удалось загрузить подсказки.',
      coordsNotFound: 'Координаты места не найдены.',
      coordsFetchError: 'Не удалось получить координаты адреса.',
      retry: 'Повтор',
      districtPlacesTitle: 'Пункты Кочкорского района',
    },
    map: {
      pointA: 'А',
      pointB: 'Б',
      fromBadge: 'Откуда',
      toBadge: 'Куда',
      selectDestHint: 'Укажите на карте или нажмите на село',
      pickOnMapShort: 'На карте',
      cancelPickShort: 'Отмена',
      pickedPointPrefix: 'Точка',
      pickedOnMapAddress: 'Выбрано на карте',
      pickBannerPrefix: 'Нажмите на карту, чтобы выбрать',
      pickBannerA: 'точку подачи (А)',
      pickBannerB: 'точку назначения (Б)',
      districtOverviewTitle: 'Обзор Кочкорского района',
      myLocationTitle: 'Моё местоположение',
      fitRouteTitle: 'Показать маршрут целиком',
      followOnTitle: 'Отключить слежение за авто',
      followOffTitle: 'Следить за машиной',
    },
    whatsappOrder: {
      nameLabel: "Ваше имя",
      namePlaceholder: "Например, Айбек",
      phoneLabel: "Ваш телефон",
      phonePlaceholder: "+996 ___ ___ ___",
      phoneError: "Укажите номер телефона, чтобы диспетчер мог вам перезвонить",
      notConfigured: "Номер WhatsApp диспетчера не настроен",
      orderBtnPrefix: "Заказать в WhatsApp",
      hint: "Откроется WhatsApp с готовой заявкой — останется нажать «Отправить».",
      sentTitle: "Заявка готова к отправке",
      sentText: "Нажмите «Отправить» в WhatsApp. Диспетчер подтвердит заказ и сообщит марку и номер машины.",
      resendBtn: "Открыть WhatsApp ещё раз",
      callBtn: "Позвонить диспетчеру",
      newOrderBtn: "Новый заказ",
      msgTitle: "Новый заказ",
      msgFrom: "Откуда",
      msgTo: "Куда",
      msgTariff: "Тариф",
      msgPrice: "Примерная цена",
      msgDistance: "Расстояние",
      msgPrefs: "Пожелания",
      msgPayment: "Оплата",
      msgName: "Имя",
      msgPhone: "Телефон",
      msgMapPoint: "на карте",
      commentLabel: "Комментарий",
      commentPlaceholderRide: "Подъезд, ориентир, сколько пассажиров…",
      commentPlaceholderCargo: "Что везём, примерный вес, нужны ли грузчики…",
      commentPlaceholderFood: "Из какого кафе и что заказать…",
      msgComment: "Комментарий",
      splitTitle: "Распределение оплаты",
      splitOrg: "Службе (20%)",
      splitDriver: "Водителю (80%)",
      msgSplit: "Распределение",
    },
    paymentModal: {
      title: 'Способ оплаты',
      cardTitle: "Банковской картой водителю",
      cardSubtitle: "Элкарт, Visa, Mastercard — терминал или перевод",
      closeAria: 'Закрыть',
      cashlessSection: 'Безналичная оплата',
      autoDebitPrefix: 'Списание автоматически · до',
      deleteCardAriaPrefix: 'Удалить карту',
      qrTitle: 'MBank / Элсом (QR-код)',
      qrSubtitle: 'Безналичный перевод по QR-коду в конце поездки',
      addCardBtn: 'Привязать карту Элкарт / Visa',
      newCardTitle: 'Новая банковская карта',
      cancel: 'Отмена',
      expiryPlaceholder: 'ММ/ГГ',
      errCardNumber: 'Введите 16 цифр номера карты',
      errExpiry: 'Укажите срок действия в формате ММ/ГГ',
      errCvc: 'Введите 3 цифры CVC',
      saveCardBtn: 'Сохранить и выбрать',
      cashSection: 'Оплата наличными (сом)',
      cashDriverTitle: 'Наличными водителю',
      cashDriverSubtitle: 'Оплата в сомах по завершении поездки',
      prepareChange: 'Подготовить сдачу:',
      doneBtn: 'Готово',
      changeOptions: {
        exact: 'Без сдачи',
        '500': 'Сдача с 500 сом',
        '1000': 'Сдача с 1 000 сом',
        '2000': 'Сдача с 2 000 сом',
      },
    },
    paymentSummary: {
      cashExact: 'Наличными водителю',
      cash500: 'Наличные (сдача с 500 сом)',
      cash1000: 'Наличные (сдача с 1 000 сом)',
      cash2000: 'Наличные (сдача с 2 000 сом)',
      qr: 'MBank / Элсом (QR)',
      cardFallback: 'Банковская карта',
    },
    driverChat: {
      ariaLabel: 'Чат с водителем',
      closeAria: 'Закрыть чат',
      inputPlaceholder: 'Написать водителю...',
      sendAria: 'Отправить сообщение',
      quickReplies: [
        'Уже выхожу',
        'Подождите у шлагбаума',
        'Буду через 2 минуты',
        'Ожидаю у главного входа',
      ],
      welcomeTemplate: (carColor, carModel, plate) =>
        `Саламатсызбы! Еду к вам на ${carColor.toLowerCase()} ${carModel} (${plate}).`,
      autoReplies: [
        'Жакшы, түшүндүм! Азыр жетип калам.',
        'Принял, спасибо! Уже подъезжаю.',
        'Хорошо, вижу вас на карте, буду через пару минут.',
      ],
    },
    historyDrawer: {
      title: 'История поездок',
      closeAria: 'Закрыть историю',
      emptyTitle: 'Поездок пока нет',
      emptyBody:
        'После завершения первой поездки здесь появится маршрут, чек и детали оплаты.',
      repeatBtn: 'Повторить',
    },
    routesErrors: {
      noRoute: 'Не удалось построить маршрут между указанными точками.',
      failedRoute: 'Ошибка расчёта маршрута. Попробуйте выбрать другую точку.',
      defaultPlaceLabel: 'Населённый пункт',
      defaultDistrictAddress: 'Кочкорский район',
      nearbyLabel: 'Место рядом',
    },
    tariffs: {
      economy: {
        name: 'Эконом',
        subtitle: 'Быстрая подача по Кочкорскому району',
        carModels: ['Белый Honda Fit', 'Серебристый Toyota Passo', 'Белый Daewoo Nexia'],
      },
      together: {
        name: "Вместе",
        subtitle: "Попутная поездка с другими пассажирами — цена за одно место",
        carModels: ["Попутный автомобиль"],
      },
      comfort: {
        name: 'Комфорт',
        subtitle: 'Просторный салон для поездок между сёлами',
        carModels: ['Белый Toyota Camry', 'Серый Hyundai Sonata', 'Белый Kia K5'],
      },
      comfort_plus: {
        name: 'Комфорт+',
        subtitle: 'Тихий ход, зарядка и комфорт на трассе',
        carModels: [
          'Серебристый Toyota Camry 70',
          'Серый Lexus ES',
          'Тёмно-серый Kia Sportage',
        ],
      },
      cargo: {
        name: "Грузотакси",
        subtitle: "Портер, Газель — переезд, стройматериалы, мебель",
        carModels: ["Hyundai Porter", "ГАЗель", "Kia Bongo"],
      },
      food: {
        name: "Доставка еды",
        subtitle: "Из кафе и магазинов Кочкора до вашей двери",
        carModels: ["Курьер на легковом авто"],
      },
    },
    preferences: {
      child_seat: 'Детское кресло (9–36 кг)',
      pet: 'Перевозка питомца',
      ac: 'Кондиционер',
      silent: 'Молчаливый водитель',
      trunk: 'Пустой багажник',
    },
    ratingTags: [
      'Вежливый водитель',
      'Чистый салон',
      'Плавное вождение',
      'Хорошее знание района',
    ],
  },

  en: {
    langShort: 'Eng',
    langName: 'English',
    docTitle: 'Jolgo — Online Taxi in Kochkor District',
    brandName: 'Jolgo',
    nav: {
      ariaLabel: 'Primary navigation',
      booking: 'Book online',
      tariffs: 'Tariffs',
      routes: 'Routes',
      payments: 'Payment',
      myRides: 'My rides',
    },
    hero: {
      eyebrow: 'Kochkor District · Naryn Region · Fares in Kyrgyzstani Som (KGS)',
      title: 'Online Taxi Booking Across Kochkor District',
      subtitle:
        "Enter your addresses and compare fares in som — your order goes straight to the dispatcher on WhatsApp. Taxi, cargo taxi and food delivery.",
    },
    booking: {
      title: 'Plan Your Ride',
      pickupPlaceholder: 'Where should we pick you up?',
      destPlaceholder: 'Where to? (village, street, landmark)',
      defaultPickupLabel: 'Kochkor, center',
      defaultPickupAddress: 'Kochkor District, Naryn Region',
      gpsLabel: 'My current location',
      swapTitle: 'Swap addresses',
      quickDistrictLabel: 'Quick destinations in Kochkor District',
      calculatingRoute: 'Building route and calculating fare in KGS...',
      retry: 'Retry',
      chooseTariff: 'Choose a tariff',
      preferencesBtn: 'Options',
      fromPricePrefix: 'from',
      seatsUnit: 'seats',
      perSeatUnit: 'per seat',
      minUnit: 'min',
      changePayment: 'Change',
      enterDestinationBtn: 'Enter destination',
      calculatingBtn: 'Calculating fare...',
      orderBtnPrefix: 'Book',
    },
    searching: {
      title: 'Finding a nearby driver',
      tariffLabel: 'Tariff',
      cancelBtn: 'Cancel search',
    },
    approaching: {
      arrivedTitle: 'Your driver has arrived',
      arrivingPrefix: 'Arrives in',
      arrivedHint: '3 min free waiting · Meet at Point A',
      distancePrefix: 'Pickup in',
      tripsCountUnit: 'trips',
      chatDriverAria: 'Message driver',
      callDriverAria: 'Call driver',
      driverPhonePrefix: 'Driver phone:',
      hidePhoneAria: 'Hide phone number',
      paymentPrefix: 'Payment:',
      speedUp: 'Speed up pickup',
      spedUp: 'Sped up (x3)',
      boardCarBtn: "I'm in the car · Start ride",
      cancelOrderBtn: 'Cancel ride',
    },
    inProgress: {
      titlePrefix: 'On the way',
      remainingPrefix: 'Remaining:',
      toPrefix: 'to',
      accelerate: 'Speed up',
      changeShort: 'Change',
    },
    completed: {
      title: 'Ride completed',
      cashTitle: 'Pay cash to driver',
      cashDuePrefix: 'Total due',
      confirmCashBtn: 'Confirm cash payment',
      cashConfirmed: 'Cash payment confirmed',
      cashlessDone: 'Paid cashless',
      rateTripPrefix: 'Rate your ride with',
      starAriaPrefix: 'Rating',
      tipTitle: 'Driver tip',
      noTip: 'None',
      doneBtn: 'Done',
    },
    highlights: [
      {title: "from 90 KGS", subtitle: "Minimum fare within Kochkor village"},
      {title: "WhatsApp", subtitle: "One-tap order to the dispatcher"},
      {title: "6 services", subtitle: "Taxi, Together, cargo taxi, food delivery"},
      {title: "Cash & Card", subtitle: "Som cash, Elkart, Visa, and QR"},
    ],
    tariffsSection: {
      title: "Tariffs & Services",
      subtitle:
        'Fares are calculated transparently in Kyrgyzstani Som by distance and travel time. Pick the right class for errands in central Kochkor or inter-village trips.',
      fromPrefix: 'from',
      baseLabel: 'Base pickup',
      perKmLabel: 'Per kilometer',
      perMinLabel: 'Travel time',
      perKmUnit: 'KGS/km',
      perMinUnit: 'KGS/min',
      choosePrefix: 'Select',
    },
    routesSection: {
      title: 'Kochkor District Destinations',
      subtitle:
        'Click any village or landmark below to set your destination from pickup and get an instant fare estimate in KGS.',
      loading: 'Loading landmarks across Kochkor District...',
      stepsTitle: 'How online booking works',
      steps: [
        {
          stepLabel: '01. Points on the map',
          title: 'Search an address or click directly on the map',
          body: 'The site builds the road route across Kochkor District and calculates the exact fare in Kyrgyzstani Som.',
        },
        {
          stepLabel: "02. Order via WhatsApp",
          title: "Send the ready-made request to the dispatcher",
          body: "Enter your name and phone and tap “Order via WhatsApp”. The dispatcher confirms the order and tells you the car model and plate number.",
        },
        {
          stepLabel: '03. Flexible payment',
          title: 'Pay by cash or cashless methods',
          body: 'Supports cash in som with change selection, Elkart & Visa cards, and instant QR transfers via MBank or Elsom.',
        },
      ],
      ctaBtn: 'Go to ride booking',
    },
    paymentsSection: {
      title: 'Cash & Cashless Payments',
      subtitle:
        "Choose a payment method in your order. From every order, 20% goes to the service and 80% to the driver.",
      cashTitle: 'Cash in Som (KGS)',
      cashDesc:
        'Pay your driver directly upon arrival. Let the driver know in advance if you need change for a 500, 1,000, or 2,000 som note.',
      cashBtn: 'Choose cash',
      cardTitle: 'Elkart, Visa, or QR Pay',
      cardDesc:
        "Pay the driver by Elkart, Visa or Mastercard (terminal or transfer), or via MBank / Elsom QR code at the end of the ride.",
      cardBtn: "Choose card or QR",
    },
    footer: {
      subtitle:
        'Online taxi service · Kochkor District, Naryn Region · Fares in Kyrgyzstani Som (KGS)',
      booking: 'Book online',
      tariffs: 'Tariffs',
      routes: 'Destinations',
      history: 'Ride history',
      chatbot: 'Support Bot (KY / RU / EN)',
    },
    addressInput: {
      pointA: 'A',
      pointB: 'B',
      pickupAria: 'Pickup address',
      destAria: 'Destination address',
      clearAria: 'Clear address',
      locateTitle: 'Detect my location',
      pickOnMapCancel: 'Cancel map selection',
      pickOnMapTitle: 'Pick on map',
      mapBtn: 'Map',
      searching: 'Searching addresses...',
      suggestionsError: 'Could not load address suggestions.',
      coordsNotFound: 'Place coordinates were not found.',
      coordsFetchError: 'Failed to retrieve address coordinates.',
      retry: 'Retry',
      districtPlacesTitle: 'Kochkor District locations',
    },
    map: {
      pointA: 'A',
      pointB: 'B',
      fromBadge: 'From',
      toBadge: 'To',
      selectDestHint: 'Pick on map or tap a landmark',
      pickOnMapShort: 'Pick on map',
      cancelPickShort: 'Cancel',
      pickedPointPrefix: 'Point',
      pickedOnMapAddress: 'Picked on map',
      pickBannerPrefix: 'Click on the map to set',
      pickBannerA: 'pickup point (A)',
      pickBannerB: 'destination point (B)',
      districtOverviewTitle: 'Kochkor District overview',
      myLocationTitle: 'My location',
      fitRouteTitle: 'Fit full route',
      followOnTitle: 'Disable car follow',
      followOffTitle: 'Follow car',
    },
    whatsappOrder: {
      nameLabel: "Your name",
      namePlaceholder: "e.g. Aibek",
      phoneLabel: "Your phone",
      phonePlaceholder: "+996 ___ ___ ___",
      phoneError: "Enter your phone number so the dispatcher can call you back",
      notConfigured: "Dispatcher WhatsApp number is not configured",
      orderBtnPrefix: "Order via WhatsApp",
      hint: "WhatsApp opens with a ready-made request — just tap “Send”.",
      sentTitle: "Your request is ready to send",
      sentText: "Tap “Send” in WhatsApp. The dispatcher will confirm the order and tell you the car model and plate number.",
      resendBtn: "Open WhatsApp again",
      callBtn: "Call the dispatcher",
      newOrderBtn: "New order",
      msgTitle: "New order",
      msgFrom: "From",
      msgTo: "To",
      msgTariff: "Tariff",
      msgPrice: "Estimated fare",
      msgDistance: "Distance",
      msgPrefs: "Preferences",
      msgPayment: "Payment",
      msgName: "Name",
      msgPhone: "Phone",
      msgMapPoint: "on the map",
      commentLabel: "Comment",
      commentPlaceholderRide: "Entrance, landmark, number of passengers…",
      commentPlaceholderCargo: "What to carry, approximate weight, loaders needed…",
      commentPlaceholderFood: "Which café and what to order…",
      msgComment: "Comment",
      splitTitle: "Payment split",
      splitOrg: "Service (20%)",
      splitDriver: "Driver (80%)",
      msgSplit: "Split",
    },
    paymentModal: {
      title: 'Payment Method',
      cardTitle: "Bank card, paid to the driver",
      cardSubtitle: "Elkart, Visa, Mastercard — terminal or transfer",
      closeAria: 'Close',
      cashlessSection: 'Cashless payment',
      autoDebitPrefix: 'Auto-charged · exp',
      deleteCardAriaPrefix: 'Remove card',
      qrTitle: 'MBank / Elsom (QR code)',
      qrSubtitle: 'Cashless QR transfer at the end of the ride',
      addCardBtn: 'Link Elkart / Visa card',
      newCardTitle: 'New bank card',
      cancel: 'Cancel',
      expiryPlaceholder: 'MM/YY',
      errCardNumber: 'Enter all 16 card digits',
      errExpiry: 'Enter expiry in MM/YY format',
      errCvc: 'Enter 3-digit CVC code',
      saveCardBtn: 'Save and select',
      cashSection: 'Cash payment (KGS)',
      cashDriverTitle: 'Cash to driver',
      cashDriverSubtitle: 'Pay in Kyrgyzstani Som after arrival',
      prepareChange: 'Prepare change from:',
      doneBtn: 'Done',
      changeOptions: {
        exact: 'Exact amount',
        '500': 'Change from 500 KGS',
        '1000': 'Change from 1,000 KGS',
        '2000': 'Change from 2,000 KGS',
      },
    },
    paymentSummary: {
      cashExact: 'Cash to driver',
      cash500: 'Cash (change from 500 KGS)',
      cash1000: 'Cash (change from 1,000 KGS)',
      cash2000: 'Cash (change from 2,000 KGS)',
      qr: 'MBank / Elsom (QR)',
      cardFallback: 'Bank card',
    },
    driverChat: {
      ariaLabel: 'Chat with driver',
      closeAria: 'Close chat',
      inputPlaceholder: 'Message driver...',
      sendAria: 'Send message',
      quickReplies: [
        'Coming out now',
        'Please wait by the gate',
        'Be there in 2 minutes',
        'Waiting at main entrance',
      ],
      welcomeTemplate: (carColor, carModel, plate) =>
        `Hello! I'm on my way in a ${carColor.toLowerCase()} ${carModel} (${plate}).`,
      autoReplies: [
        'Got it, thank you! Almost there.',
        'Understood, I see you on the map and will arrive shortly.',
        'Sure, no problem! Pulling up in a couple of minutes.',
      ],
    },
    historyDrawer: {
      title: 'Ride History',
      closeAria: 'Close history',
      emptyTitle: 'No rides yet',
      emptyBody:
        'After completing your first trip, your route, receipt, and payment details will appear here.',
      repeatBtn: 'Repeat',
    },
    routesErrors: {
      noRoute: 'Could not find a driving route between these points.',
      failedRoute: 'Route calculation error. Please try another point.',
      defaultPlaceLabel: 'Settlement',
      defaultDistrictAddress: 'Kochkor District',
      nearbyLabel: 'Nearby place',
    },
    tariffs: {
      economy: {
        name: 'Economy',
        subtitle: 'Quick pickup across Kochkor District',
        carModels: ['White Honda Fit', 'Silver Toyota Passo', 'White Daewoo Nexia'],
      },
      together: {
        name: "Together",
        subtitle: "Shared ride with other passengers — price per seat",
        carModels: ["Shared car"],
      },
      comfort: {
        name: 'Comfort',
        subtitle: 'Spacious cabin for inter-village rides',
        carModels: ['White Toyota Camry', 'Grey Hyundai Sonata', 'White Kia K5'],
      },
      comfort_plus: {
        name: 'Comfort+',
        subtitle: 'Quiet ride, phone charging, and extra comfort',
        carModels: [
          'Silver Toyota Camry 70',
          'Grey Lexus ES',
          'Dark grey Kia Sportage',
        ],
      },
      cargo: {
        name: "Cargo taxi",
        subtitle: "Porter, Gazelle — moving, building materials, furniture",
        carModels: ["Hyundai Porter", "GAZelle", "Kia Bongo"],
      },
      food: {
        name: "Food delivery",
        subtitle: "From Kochkor cafés and shops to your door",
        carModels: ["Courier by car"],
      },
    },
    preferences: {
      child_seat: 'Child seat (9–36 kg)',
      pet: 'Pet transport',
      ac: 'Air conditioning',
      silent: 'Quiet driver',
      trunk: 'Empty trunk',
    },
    ratingTags: [
      'Polite driver',
      'Clean cabin',
      'Smooth driving',
      'Knows the area well',
    ],
  },
};
