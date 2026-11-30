import { ClientLang } from './client-user.entity';
import { LeanTexts } from './lean';

/** Texts of the client web app (/app). The keys under `js` are sent to app.js. */
export interface ClientDict {
  title: string;
  login: {
    heading: string;
    sub: string;
    login: string;
    password: string;
    submit: string;
    wrong: string;
    disabled: string;
    appDisabled: string;
    tooMany: string;
    footer: string;
  };
  logout: string;
  /** Reasoning of a lean signal, built from the indicators that agree. */
  lean: LeanTexts;
  js: {
    hello: string;
    left: string;
    leftShort: string;
    pairsTitle: string;
    pairsSub: string;
    analyze: string;
    locked: string;
    nextIn: string;
    dailyLimit: string;
    dailyLimitText: string;
    cooldown: string;
    cooldownText: string;
    analyzing: string;
    steps: string[];
    signalReady: string;
    buy: string;
    sell: string;
    confidence: string;
    entry: string;
    expiry: string;
    expiresIn: string;
    expired: string;
    stopLoss: string;
    tp1: string;
    tp2: string;
    reasoning: string;
    chart: string;
    done: string;
    noSignal: string;
    noSignalText: string;
    closed: string;
    closedText: string;
    failed: string;
    failedText: string;
    busy: string;
    tryAnother: string;
    history: string;
    historyEmpty: string;
    status: Record<'OPEN' | 'WIN' | 'LOSS' | 'EXPIRED', string>;
    minutes: string;
    sessionExpired: string;
    timeframe: string;
    disclaimer: string;
    more: string;
    less: string;
    openChart: string;
    timeLeft: string;
    hardTitle: string;
    hardSub: string;
    hardRun: string;
    hardLeft: string;
    hardLocked: string;
    hardLimitText: string;
    hardScanning: string;
    hardChecked: string;
    hardDeep: string;
    hardWinner: string;
    hardBadge: string;
    scanning: string;
    checked: string;
  };
}

const en: ClientDict = {
  title: 'MultiAI Terminal',
  login: {
    heading: 'Welcome back',
    sub: 'Sign in to your MultiAI trading terminal',
    login: 'Login',
    password: 'Password',
    submit: 'Sign in',
    wrong: 'Wrong login or password',
    disabled: 'This account is disabled. Contact support.',
    appDisabled: 'The terminal is temporarily unavailable. Please try later.',
    tooMany: 'Too many attempts. Try again in 15 minutes.',
    footer: 'Access is provided by your MultiAITrading manager.',
  },
  logout: 'Log out',
  lean: {
    trendUp: 'trend is up',
    trendDown: 'trend is down',
    momentumUp: 'momentum is rising',
    momentumDown: 'momentum is falling',
    rsiAbove: 'RSI is above 50',
    rsiBelow: 'RSI is below 50',
  },
  js: {
    hello: 'Welcome, {name}',
    left: '{n} of {total} signals left today',
    leftShort: '{n}/{total} today',
    pairsTitle: 'Choose a pair to analyze',
    pairsSub: 'Our AI models scan trend, momentum, structure and volatility in real time.',
    analyze: 'Analyze',
    locked: 'Locked',
    nextIn: 'Next analysis in {t}',
    dailyLimit: 'Daily limit reached',
    dailyLimitText: 'You have used all signals for today. New signals unlock in {t}.',
    cooldown: 'AI is recalibrating',
    cooldownText: 'The next analysis is available in {t}.',
    analyzing: 'AI is analyzing {pair}',
    steps: [
      'Connecting to live market data',
      'Loading price history',
      'Detecting trend direction',
      'Measuring momentum — RSI & MACD',
      'Mapping market structure & key levels',
      'Evaluating volatility — ATR',
      'Cross-checking AI models',
      'Calculating risk & reward',
      'Generating signal',
    ],
    signalReady: 'Signal ready',
    buy: 'BUY',
    sell: 'SELL',
    confidence: 'Confidence',
    entry: 'Entry',
    expiry: 'Expiry',
    expiresIn: 'Expires in {t}',
    expired: 'Expired',
    stopLoss: 'Stop loss',
    tp1: 'Take profit 1',
    tp2: 'Take profit 2',
    reasoning: 'AI reasoning',
    chart: 'Chart',
    done: 'Done',
    noSignal: 'No clear setup on {pair}',
    noSignalText: 'The market is unclear right now, so the AI holds back. This attempt was not counted — try another pair.',
    closed: 'Market is closed',
    closedText: 'Forex is closed for the weekend. Analyses resume when the market opens. Nothing was counted.',
    failed: 'Analysis interrupted',
    failedText: 'Market data did not respond in time. Nothing was counted — please try again.',
    busy: 'An analysis is already running.',
    tryAnother: 'Choose another pair',
    history: 'Your signals',
    historyEmpty: 'Your signals will appear here.',
    status: { OPEN: 'Active', WIN: 'Win', LOSS: 'Loss', EXPIRED: 'Draw' },
    minutes: '{n} min',
    sessionExpired: 'Session expired — please sign in again.',
    timeframe: 'Timeframe',
    disclaimer: 'Trading involves risk. Signals are analytical information, not financial advice.',
    more: 'More',
    less: 'Less',
    openChart: 'Tap to enlarge',
    timeLeft: 'Time left',
    hardTitle: 'Hard analytics',
    hardSub: 'AI scans all {n} pairs and picks the strongest opportunity right now.',
    hardRun: 'Run hard analytics',
    hardLeft: '{n} of {total} today',
    hardLocked: 'Available again in {t}',
    hardLimitText: "You've used today's hard analytics. It unlocks in {t}.",
    hardScanning: 'Hard analytics: scanning the market',
    hardChecked: 'Pairs checked {n} / {total}',
    hardDeep: 'Deep analysis of the strongest pairs…',
    hardWinner: 'Strongest opportunity: {pair}',
    hardBadge: 'Hard analytics',
    scanning: 'scanning',
    checked: 'checked',
  },
};

const ru: ClientDict = {
  title: 'MultiAI Терминал',
  login: {
    heading: 'С возвращением',
    sub: 'Войдите в торговый терминал MultiAI',
    login: 'Логин',
    password: 'Пароль',
    submit: 'Войти',
    wrong: 'Неверный логин или пароль',
    disabled: 'Аккаунт отключён. Свяжитесь с поддержкой.',
    appDisabled: 'Терминал временно недоступен. Попробуйте позже.',
    tooMany: 'Слишком много попыток. Попробуйте через 15 минут.',
    footer: 'Доступ выдаёт ваш менеджер MultiAITrading.',
  },
  logout: 'Выйти',
  lean: {
    trendUp: 'тренд восходящий',
    trendDown: 'тренд нисходящий',
    momentumUp: 'импульс растёт',
    momentumDown: 'импульс падает',
    rsiAbove: 'RSI выше 50',
    rsiBelow: 'RSI ниже 50',
  },
  js: {
    hello: 'Добро пожаловать, {name}',
    left: 'Осталось {n} из {total} сигналов сегодня',
    leftShort: '{n}/{total} сегодня',
    pairsTitle: 'Выберите пару для анализа',
    pairsSub: 'Наши AI-модели анализируют тренд, импульс, структуру и волатильность в реальном времени.',
    analyze: 'Анализ',
    locked: 'Закрыто',
    nextIn: 'Следующий анализ через {t}',
    dailyLimit: 'Дневной лимит исчерпан',
    dailyLimitText: 'Все сигналы на сегодня использованы. Новые откроются через {t}.',
    cooldown: 'AI перекалибруется',
    cooldownText: 'Следующий анализ будет доступен через {t}.',
    analyzing: 'AI анализирует {pair}',
    steps: [
      'Подключение к рыночным данным',
      'Загрузка истории цен',
      'Определение направления тренда',
      'Измерение импульса — RSI и MACD',
      'Структура рынка и ключевые уровни',
      'Оценка волатильности — ATR',
      'Перекрёстная проверка AI-моделей',
      'Расчёт риска и прибыли',
      'Формирование сигнала',
    ],
    signalReady: 'Сигнал готов',
    buy: 'ПОКУПКА',
    sell: 'ПРОДАЖА',
    confidence: 'Уверенность',
    entry: 'Вход',
    expiry: 'Экспирация',
    expiresIn: 'Истекает через {t}',
    expired: 'Истёк',
    stopLoss: 'Стоп-лосс',
    tp1: 'Тейк-профит 1',
    tp2: 'Тейк-профит 2',
    reasoning: 'Анализ AI',
    chart: 'График',
    done: 'Готово',
    noSignal: 'Нет чёткого сетапа по {pair}',
    noSignalText: 'Рынок сейчас неясен, поэтому AI воздерживается. Попытка не засчитана — попробуйте другую пару.',
    closed: 'Рынок закрыт',
    closedText: 'Форекс закрыт на выходные. Анализ возобновится после открытия рынка. Ничего не засчитано.',
    failed: 'Анализ прерван',
    failedText: 'Рыночные данные не ответили вовремя. Ничего не засчитано — попробуйте снова.',
    busy: 'Анализ уже выполняется.',
    tryAnother: 'Выбрать другую пару',
    history: 'Ваши сигналы',
    historyEmpty: 'Здесь появятся ваши сигналы.',
    status: { OPEN: 'Активен', WIN: 'Плюс', LOSS: 'Минус', EXPIRED: 'Возврат' },
    minutes: '{n} мин',
    sessionExpired: 'Сессия истекла — войдите снова.',
    timeframe: 'Таймфрейм',
    disclaimer: 'Торговля связана с риском. Сигналы — аналитическая информация, а не финансовая рекомендация.',
    more: 'Подробнее',
    less: 'Свернуть',
    openChart: 'Нажмите, чтобы увеличить',
    timeLeft: 'Осталось',
    hardTitle: 'Hard-аналитика',
    hardSub: 'AI проверяет все {n} пар и выбирает самую сильную возможность прямо сейчас.',
    hardRun: 'Запустить hard-аналитику',
    hardLeft: '{n} из {total} сегодня',
    hardLocked: 'Снова доступно через {t}',
    hardLimitText: 'Hard-аналитика на сегодня использована. Откроется через {t}.',
    hardScanning: 'Hard-аналитика: сканирование рынка',
    hardChecked: 'Проверено пар {n} / {total}',
    hardDeep: 'Глубокий анализ сильнейших пар…',
    hardWinner: 'Самая сильная возможность: {pair}',
    hardBadge: 'Hard-аналитика',
    scanning: 'сканирование',
    checked: 'проверено',
  },
};

const hy: ClientDict = {
  title: 'MultiAI Տերմինալ',
  login: {
    heading: 'Բարի վերադարձ',
    sub: 'Մուտք գործեք MultiAI թրեյդինգ տերմինալ',
    login: 'Մուտքանուն',
    password: 'Գաղտնաբառ',
    submit: 'Մուտք',
    wrong: 'Սխալ մուտքանուն կամ գաղտնաբառ',
    disabled: 'Հաշիվն անջատված է։ Կապվեք աջակցման հետ։',
    appDisabled: 'Տերմինալը ժամանակավորապես անհասանելի է։ Փորձեք ավելի ուշ։',
    tooMany: 'Չափազանց շատ փորձեր։ Փորձեք 15 րոպեից։',
    footer: 'Մուտքը տրամադրում է ձեր MultiAITrading մենեջերը։',
  },
  logout: 'Ելք',
  lean: {
    trendUp: 'թրենդը աճող է',
    trendDown: 'թրենդը նվազող է',
    momentumUp: 'իմպուլսը աճում է',
    momentumDown: 'իմպուլսը նվազում է',
    rsiAbove: 'RSI-ն 50-ից բարձր է',
    rsiBelow: 'RSI-ն 50-ից ցածր է',
  },
  js: {
    hello: 'Բարի գալուստ, {name}',
    left: 'Այսօր մնացել է {n} / {total} սիգնալ',
    leftShort: '{n}/{total} այսօր',
    pairsTitle: 'Ընտրեք զույգը վերլուծության համար',
    pairsSub: 'Մեր AI մոդելները իրական ժամանակում վերլուծում են թրենդը, իմպուլսը, կառուցվածքը և տատանողականությունը։',
    analyze: 'Վերլուծել',
    locked: 'Փակ է',
    nextIn: 'Հաջորդ վերլուծությունը՝ {t}',
    dailyLimit: 'Օրական սահմանաչափը սպառված է',
    dailyLimitText: 'Այսօրվա բոլոր սիգնալներն օգտագործված են։ Նորերը կբացվեն {t}-ից։',
    cooldown: 'AI-ն վերակալիբրվում է',
    cooldownText: 'Հաջորդ վերլուծությունը հասանելի կլինի {t}-ից։',
    analyzing: 'AI-ն վերլուծում է {pair}',
    steps: [
      'Միացում շուկայական տվյալներին',
      'Գնային պատմության բեռնում',
      'Թրենդի ուղղության որոշում',
      'Իմպուլսի չափում — RSI և MACD',
      'Շուկայի կառուցվածք և հիմնական մակարդակներ',
      'Տատանողականության գնահատում — ATR',
      'AI մոդելների խաչաձև ստուգում',
      'Ռիսկի և շահույթի հաշվարկ',
      'Սիգնալի ձևավորում',
    ],
    signalReady: 'Սիգնալը պատրաստ է',
    buy: 'ԳՆԵԼ',
    sell: 'ՎԱՃԱՌԵԼ',
    confidence: 'Վստահություն',
    entry: 'Մուտք',
    expiry: 'Ժամկետ',
    expiresIn: 'Ավարտվում է {t}-ից',
    expired: 'Ավարտված',
    stopLoss: 'Ստոպ-լոս',
    tp1: 'Թեյք-պրոֆիտ 1',
    tp2: 'Թեյք-պրոֆիտ 2',
    reasoning: 'AI վերլուծություն',
    chart: 'Գրաֆիկ',
    done: 'Պատրաստ',
    noSignal: '{pair}-ի համար հստակ սեթափ չկա',
    noSignalText: 'Շուկան հիմա անորոշ է, ուստի AI-ն զերծ է մնում։ Փորձը չի հաշվվել — ընտրեք այլ զույգ։',
    closed: 'Շուկան փակ է',
    closedText: 'Ֆորեքսը փակ է հանգստյան օրերին։ Վերլուծությունը կվերսկսվի շուկայի բացվելուն պես։ Ոչինչ չի հաշվվել։',
    failed: 'Վերլուծությունն ընդհատվեց',
    failedText: 'Շուկայական տվյալները ժամանակին չպատասխանեցին։ Ոչինչ չի հաշվվել — փորձեք կրկին։',
    busy: 'Վերլուծությունն արդեն ընթանում է։',
    tryAnother: 'Ընտրել այլ զույգ',
    history: 'Ձեր սիգնալները',
    historyEmpty: 'Այստեղ կհայտնվեն ձեր սիգնալները։',
    status: { OPEN: 'Ակտիվ', WIN: 'Շահում', LOSS: 'Կորուստ', EXPIRED: 'Վերադարձ' },
    minutes: '{n} րոպե',
    sessionExpired: 'Սեսիան ավարտվել է — մուտք գործեք կրկին։',
    timeframe: 'Թայմֆրեյմ',
    disclaimer: 'Թրեյդինգը կապված է ռիսկի հետ։ Սիգնալները վերլուծական տեղեկատվություն են, ոչ թե ֆինանսական խորհուրդ։',
    more: 'Ավելին',
    less: 'Փակել',
    openChart: 'Սեղմեք՝ մեծացնելու համար',
    timeLeft: 'Մնացել է',
    hardTitle: 'Hard վերլուծություն',
    hardSub: 'AI-ն ստուգում է բոլոր {n} զույգերը և ընտրում ամենաուժեղ հնարավորությունը հենց հիմա։',
    hardRun: 'Գործարկել hard վերլուծությունը',
    hardLeft: 'Այսօր՝ {n} / {total}',
    hardLocked: 'Կրկին հասանելի՝ {t}',
    hardLimitText: 'Այսօրվա hard վերլուծությունն օգտագործված է։ Կբացվի {t}-ից։',
    hardScanning: 'Hard վերլուծություն․ շուկայի սկանավորում',
    hardChecked: 'Ստուգված զույգեր՝ {n} / {total}',
    hardDeep: 'Ամենաուժեղ զույգերի խորը վերլուծություն…',
    hardWinner: 'Ամենաուժեղ հնարավորությունը՝ {pair}',
    hardBadge: 'Hard վերլուծություն',
    scanning: 'սկանավորում',
    checked: 'ստուգված',
  },
};

export const CLIENT_DICTIONARIES: Record<ClientLang, ClientDict> = { en, ru, hy };
export const CLIENT_LANG_NAMES: Record<ClientLang, string> = { en: 'English', ru: 'Русский', hy: 'Հայերեն' };
