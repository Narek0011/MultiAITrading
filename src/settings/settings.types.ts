export type StrategyMode = 'AI' | 'CUSTOM';
export type Lang = 'en' | 'ru' | 'es';
/** Website languages: en/ru/es plus a language for each main visitor country (the bot and TikTok stay en/ru/es). */
export type SiteLang = Lang | 'hy' | 'zh' | 'ko' | 'ja' | 'id' | 'de' | 'fr' | 'pl' | 'ro' | 'pt' | 'tr' | 'ar' | 'bg';
/** News channels can also post in Armenian. */
export type NewsLang = Lang | 'hy';
/** Channel signals can also be posted in Armenian. */
export type SignalLang = Lang | 'hy';
export type Timeframe = '1min' | '5min' | '15min' | '30min' | '1h' | '4h';
export type Session = 'sydney' | 'tokyo' | 'london' | 'newyork';
/** 'interval' = scan every N minutes; 'times' = post the best signal(s) at fixed times of day. */
export type SignalScheduleMode = 'interval' | 'times' | 'every';
/** 'forex' = chart + entry/TP/SL; 'expiry' = UP/DOWN banner with a fixed expiration (e.g. 2 min). */
export type SignalStyle = 'forex' | 'expiry';

export interface GeneralSettings {
  botEnabled: boolean;
  mode: StrategyMode;
  timeframe: Timeframe;
  signalStyle: SignalStyle;
  /** Expiration of 'expiry' style signals, in minutes. */
  expiryMinutes: number;
  scanIntervalMinutes: number;
  scheduleMode: SignalScheduleMode;
  /** Times of day for 'times' mode, e.g. "15:00, 18:00, 22:00". */
  signalTimes: string;
  /** IANA timezone the signal times are in. */
  signalTimezone: string;
  /** How many signals (best confidence first) each time posts. */
  signalsPerTime: number;
  /** 'every' mode: one signal (the best pair) every N minutes, on the clock (:00, :15, …). */
  everyMinutes: number;
  /** 'every' mode: when no pair reaches the min confidence, the best one is still posted if at least this. */
  everyFloorConfidence: number;
  /** If nothing qualifies at a time, keep retrying for this many minutes (0 = one try). */
  signalTimeWindowMinutes: number;
  maxSignalsPerDay: number;
  pairCooldownMinutes: number;
  onePerPairWhileOpen: boolean;
  sessions: Session[];
  skipWeekends: boolean;
  signalLanguage: SignalLang;
}

export interface AiSettings {
  /** Anthropic key: Claude does the signal analysis. */
  anthropicApiKey: string;
  /** OpenAI key, used only as the fallback key for news / TikTok content (see common/openai.ts). */
  apiKey: string;
  /** Claude model id, e.g. claude-opus-5. */
  model: string;
  candlesCount: number;
  minConfidence: number;
  useHigherTimeframe: boolean;
  levelsSource: 'ai' | 'atr';
  systemPrompt: string;
}

export interface CustomStrategySettings {
  candlesCount: number;
  rsiPeriod: number;
  rsiOverbought: number;
  rsiOversold: number;
  emaFast: number;
  emaSlow: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  requiredConfirmations: number;
  minConfidence: number;
  /** Expiry-style signals (UP/DOWN) use their own setup on closed 1-min candles with the 15-min trend. */
  expiryRsiPeriod: number;
  /** BUY needs the 1-min RSI to have dipped below this (SELL: above 100 − this). */
  expiryPullbackRsi: number;
  /** 1-min ATR band (pips) outside which no expiry signal is given. */
  expiryMinAtrPips: number;
  expiryMaxAtrPips: number;
}

export interface RiskSettings {
  atrPeriod: number;
  slAtrMultiplier: number;
  tp1RiskReward: number;
  tp2RiskReward: number;
  expiryHours: number;
  breakevenAfterTp1: boolean;
}

/** One Telegram channel signals are posted to, in its own language. */
export interface SignalChannel {
  /** Short stable id stored with each posted signal (e.g. "main"). */
  key: string;
  name: string;
  /** @name or -100… id. */
  chatId: string;
  language: SignalLang;
  enabled: boolean;
}

export interface TelegramSettings {
  botToken: string;
  /** Main signals channel (kept in sync with the first active channel; also used by the access gate). */
  channelId: string;
  /** Every signal goes to each active channel in its language. Empty = channelId in the AI analysis language. */
  channels: SignalChannel[];
  showReasoning: boolean;
  showConfidence: boolean;
  sendChart: boolean;
  postResults: boolean;
  /** Telegram custom emoji IDs for expiry-style posts; empty = the standard emoji fallback. */
  emojiUp: string;
  emojiDown: string;
  emojiClock: string;
  emojiAi: string;
  emojiBullet: string;
  emojiConfidence: string;
  emojiFooter: string;
  /** More custom emoji for every post, one "emoji id" per line (e.g. "✅ 5373001317042101552"). */
  emojiMap: string;
  /** Post "AI is analyzing…" before scheduled signals and delete it when the signal is out. */
  analyzingMessage: boolean;
  /** Post signals from a Telegram (Premium) user account instead of the bot, so custom emoji show. */
  userPosting: boolean;
  /** api_id / api_hash from my.telegram.org. */
  userApiId: string;
  userApiHash: string;
  /** Login session of that account (set by the admin login flow). */
  userSession: string;
  /** Who is logged in, for the admin page. */
  userName: string;
}

export interface MarketDataSettings {
  apiKey: string;
  requestsPerMinute: number;
}

/** A real member review shown on the website; `image` is a file in storage/reviews ('' = none). */
export interface LandingReview {
  key: string;
  name: string;
  text: string;
  image: string;
  enabled: boolean;
}

export interface LandingSettings {
  signalsChannelUrl: string;
  supportUrl: string;
  /** Public Telegram channel where anyone can see signals/results before joining ('' = hidden). */
  publicChannelUrl: string;
  showStats: boolean;
  showRecentResults: boolean;
  vipEnabled: boolean;
  /** Shown as written, e.g. "$49 / month". */
  vipPrice: string;
  /** One VIP perk per line, shown as written (not translated). */
  vipPerks: string;
  reviews: LandingReview[];
}

export interface BotSettings {
  welcomeEnabled: boolean;
  welcomeEn: string;
  welcomeRu: string;
  welcomeEs: string;
  showChannelButton: boolean;
  showSupportButton: boolean;
}

export interface AccessSettings {
  enabled: boolean;
  referralUrl: string;
  /** Telegram user ids (comma separated) that get approve/reject requests in the bot. */
  adminTelegramIds: string;
  /** Join-request invite link of the private channel, generated from the admin panel. */
  joinLink: string;
  stepsEn: string;
  stepsRu: string;
  stepsEs: string;
}

export interface ClientsSettings {
  /** Master switch for the client web app (/app). Off = logins and analyses are refused. */
  enabled: boolean;
  /** Signals each client account may receive per UTC day, unless the account has its own limit. */
  defaultSignalsPerDay: number;
  /** Hard analytics runs (scan all pairs, signal on the strongest) each account may use per UTC day. */
  defaultHardPerDay: number;
  /** Minutes a client waits after a signal before the next analysis, unless the account has its own value. */
  defaultCooldownMinutes: number;
  /** Shortest time the step-by-step analysis animation runs, even when the analysis is faster. */
  minAnalysisSeconds: number;
  /** No clear setup: give the direction trend, momentum and RSI lean to instead of "no signal". */
  leanSignals: boolean;
}

export type NewsSourceMode = 'ai' | 'custom' | 'both';

/** One Telegram channel the news can be posted to. The signals bot must be an admin there. */
export interface NewsChannel {
  /** Short stable id used in schedule slots and post rows (e.g. "main"). */
  key: string;
  name: string;
  /** @name or -100… id. */
  chatId: string;
  /** Public link, e.g. https://t.me/multi_ai_news (used on the website). */
  url: string;
  /** Posts are translated into this language for the channel. */
  language: NewsLang;
  enabled: boolean;
}

export interface NewsSettings {
  enabled: boolean;
  /** Channels posts go to. Empty = the legacy single channel below (channelId + language). */
  channels: NewsChannel[];
  /** Legacy single channel, e.g. @multi_ai_news — used only while `channels` is empty. */
  channelId: string;
  /** Legacy public link — used only while `channels` is empty. */
  channelUrl: string;
  /** Key of the channel whose link is shown on the website; empty = the first one with a link. */
  websiteChannel: string;
  language: NewsLang;
  sourceMode: NewsSourceMode;
  /** Custom news sources: one URL per line (RSS/Atom, JSON or a web page). */
  sources: string;
  /** Daily schedule, "HH:MM|type[|format[|channelKey,…]]". Format defaults to auto, channels to all enabled. */
  slots: string[];
  /** IANA timezone the slot times are in, e.g. Europe/Moscow. */
  timezone: string;
  skipWeekends: boolean;
  withChart: boolean;
  /** Extra instructions appended to the writing prompt. */
  instructions: string;
  /** A few real posts from the channel; the AI copies their voice (not their content). */
  styleExamples: string;
  /** OpenAI key for news posts; empty = use the key from AI settings. */
  apiKey: string;
  /** Model for news posts — separate from the signal model so they don't share one rate limit. */
  model: string;
}

/** TikTok developer app + the connected account (tokens are filled by the Connect flow). */
export interface TikTokSettings {
  clientKey: string;
  clientSecret: string;
  /** Default language for AI posts. */
  language: Lang;
  accessToken: string;
  refreshToken: string;
  /** ms since epoch */
  tokenExpiresAt: number;
  refreshExpiresAt: number;
  openId: string;
  displayName: string;
  avatarUrl: string;
}

/** Terms of Service and Privacy Policy, editable in Admin → Legal pages. Texts use a simple format (see legal-format.ts). */
export interface LegalSettings {
  companyName: string;
  /** Shown for {email}; empty = the support link from Landing settings. */
  contactEmail: string;
  /** YYYY-MM-DD, shown in the page's language. */
  updated: string;
  termsEn: string;
  termsRu: string;
  termsEs: string;
  privacyEn: string;
  privacyRu: string;
  privacyEs: string;
}

export interface AppSettings {
  general: GeneralSettings;
  ai: AiSettings;
  custom: CustomStrategySettings;
  risk: RiskSettings;
  telegram: TelegramSettings;
  marketData: MarketDataSettings;
  landing: LandingSettings;
  bot: BotSettings;
  access: AccessSettings;
  news: NewsSettings;
  tiktok: TikTokSettings;
  legal: LegalSettings;
  clients: ClientsSettings;
}

export type SettingsGroup = keyof AppSettings;

export const SETTINGS_GROUPS: SettingsGroup[] = ['general', 'ai', 'custom', 'risk', 'telegram', 'marketData', 'landing', 'bot', 'access', 'news', 'tiktok', 'legal', 'clients'];

/** Fields that are never sent back to the browser in full. */
export const SECRET_FIELDS: Partial<Record<SettingsGroup, string[]>> = {
  ai: ['anthropicApiKey', 'apiKey'],
  telegram: ['botToken', 'userApiHash', 'userSession'],
  marketData: ['apiKey'],
  news: ['apiKey'],
  tiktok: ['clientSecret', 'accessToken', 'refreshToken'],
};
