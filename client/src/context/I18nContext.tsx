import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  ClientLanguage,
  TranslationKey,
  TRANSLATIONS
} from '../lib/i18n.js';

interface I18nContextType {
  language: ClientLanguage;
  setLanguage: (lang: ClientLanguage | string) => void;
  t: (key: TranslationKey) => string;
  dir: 'ltr' | 'rtl';
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Locked to English-only for now; multi-language helpers remain in lib/i18n.ts for future re-enablement.
  const [language, setLanguageState] = useState<ClientLanguage>('en');

  const dir: 'ltr' | 'rtl' = 'ltr';

  useEffect(() => {
    try {
      document.documentElement.lang = 'en';
      document.documentElement.dir = dir;
      localStorage.setItem('yatrio-language', 'en');
    } catch (e) {}
  }, [language, dir]);

  const setLanguage = (_lang: ClientLanguage | string) => {
    setLanguageState('en');
    try {
      localStorage.setItem('yatrio-language', 'en');
    } catch (e) {}
  };

  const t = (key: TranslationKey): string => {
    const dict = TRANSLATIONS[language] || TRANSLATIONS.en;
    return dict[key] || TRANSLATIONS.en[key] || key;
  };

  return (
    <I18nContext.Provider value={{ language, setLanguage, t, dir }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = (): I18nContextType => {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return context;
};
