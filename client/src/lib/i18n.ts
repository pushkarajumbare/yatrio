/**
 * Yatrio Frontend Localization (i18n) Engine
 * Supported Languages: English ('en'), Hindi ('hi'), Marathi ('mr'), Spanish ('es'), French ('fr'), German ('de'), Japanese ('ja'), Arabic ('ar')
 */

export type ClientLanguage = 'en' | 'hi' | 'mr';

export const CLIENT_LANGUAGES: ClientLanguage[] = ['en', 'hi', 'mr'];

export interface TranslationDictionary {
  'nav.explore': string;
  'nav.planner': string;
  'nav.myTrips': string;
  'nav.stories': string;
  'nav.hotels': string;
  'nav.dining': string;
  'nav.tagline': string;
  'nav.menu': string;
  'common.verified': string;
  'common.checkLocally': string;
  'common.loading': string;
  'common.save': string;
  'common.cancel': string;
  'common.day': string;
  'common.days': string;
  'common.budget': string;
  'status.aiUnavailable': string;
}

export type TranslationKey = keyof TranslationDictionary;

export const TRANSLATIONS: Record<ClientLanguage, TranslationDictionary> = {
  en: {
    'nav.explore': 'Explore',
    'nav.planner': 'AI Planner',
    'nav.myTrips': 'My Trips',
    'nav.stories': 'Stories',
    'nav.hotels': 'Hotels',
    'nav.dining': 'Dining',
    'nav.tagline': 'Journey Atlas',
    'nav.menu': 'Navigation Menu',
    'common.verified': 'Verified',
    'common.checkLocally': 'Check locally',
    'common.loading': 'Loading...',
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.day': 'Day',
    'common.days': 'Days',
    'common.budget': 'Budget',
    'status.aiUnavailable': 'AI unavailable: basic verified plan',
  },
  hi: {
    'nav.explore': 'एक्सप्लोर करें',
    'nav.planner': 'एआई प्लानर',
    'nav.myTrips': 'मेरी यात्राएं',
    'nav.stories': 'कहानियां',
    'nav.hotels': 'होटल',
    'nav.dining': 'खान-पान',
    'nav.tagline': 'यात्रा एटलस',
    'nav.menu': 'नेविगेशन मेनू',
    'common.verified': 'सत्यापित',
    'common.checkLocally': 'स्थानीय रूप से जांचें',
    'common.loading': 'लोड हो रहा है...',
    'common.save': 'सहेजें',
    'common.cancel': 'रद्द करें',
    'common.day': 'दिन',
    'common.days': 'दिन',
    'common.budget': 'बजट',
    'status.aiUnavailable': 'एआई अनुपलब्ध: बुनियादी सत्यापित योजना',
  },
  mr: {
    'nav.explore': 'अन्वेषण',
    'nav.planner': 'एआय नियोजक',
    'nav.myTrips': 'माझ्या सहली',
    'nav.stories': 'कथा',
    'nav.hotels': 'हॉटेल्स',
    'nav.dining': 'भोजन',
    'nav.tagline': 'प्रवास नकाशा',
    'nav.menu': 'मेनू',
    'common.verified': 'पडताळलेले',
    'common.checkLocally': 'स्थानिक पातळीवर तपासा',
    'common.loading': 'लोड होत आहे...',
    'common.save': 'जतन करा',
    'common.cancel': 'रद्द करा',
    'common.day': 'दिवस',
    'common.days': 'दिवस',
    'common.budget': 'बजेट',
    'status.aiUnavailable': 'एआय अनुपलब्ध: मूलभूत पडताळलेली योजना',
  },
};

/**
 * Normalizes language codes like 'en-US', 'ES', 'hi' to ClientLanguage
 */
export function normalizeClientLanguage(lang?: string): ClientLanguage {
  if (!lang) return 'en';
  const clean = lang.trim().toLowerCase().slice(0, 2);
  if (CLIENT_LANGUAGES.includes(clean as ClientLanguage)) {
    return clean as ClientLanguage;
  }
  return 'en';
}

/**
 * Maps currency code to symbol
 */
export function getCurrencySymbol(currency?: string): string {
  if (!currency) return '₹';
  const c = currency.trim().toUpperCase();
  switch (c) {
    case 'INR': return '₹';
    case 'USD': return '$';
    case 'EUR': return '€';
    case 'GBP': return '£';
    case 'JPY': return '¥';
    case 'CNY': return '¥';
    case 'VND': return '₫';
    case 'THB': return '฿';
    case 'AED': return 'AED ';
    case 'SAR': return 'SAR ';
    case 'AUD': return 'A$';
    case 'CAD': return 'C$';
    case 'CHF': return 'CHF ';
    default:
      if (['₹', '$', '€', '£', '¥', '₫', '฿'].includes(c)) return c;
      return '₹';
  }
}
