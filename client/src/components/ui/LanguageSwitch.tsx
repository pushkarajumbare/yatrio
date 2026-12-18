import React, { useState, useRef, useEffect } from 'react';
import { Languages, ChevronDown, Check } from 'lucide-react';
import { useI18n } from '../../context/I18nContext.js';

export type LanguageCode = 'EN' | 'HI' | 'MR';

const VALID_CODES: LanguageCode[] = ['EN', 'HI', 'MR'];

export interface LanguageSwitchProps {
  currentLanguage?: LanguageCode;
  onLanguageChange?: (lang: LanguageCode) => void;
  className?: string;
}

export const LanguageSwitch: React.FC<LanguageSwitchProps> = ({
  currentLanguage = 'EN',
  onLanguageChange,
  className = '',
}) => {
  let i18nContext: ReturnType<typeof useI18n> | undefined;
  try {
    i18nContext = useI18n();
  } catch (e) {
    // Graceful fallback when outside I18nProvider
  }

  const [isOpen, setIsOpen] = useState(false);
  const [selected, setSelected] = useState<LanguageCode>(() => {
    if (i18nContext?.language) {
      const candidate = i18nContext.language.toUpperCase() as LanguageCode;
      return VALID_CODES.includes(candidate) ? candidate : 'EN';
    }
    const saved = typeof localStorage === 'undefined' ? '' : localStorage.getItem('yatrio-language')?.toUpperCase();
    return (saved && VALID_CODES.includes(saved as LanguageCode) ? saved : currentLanguage) as LanguageCode;
  });
  const containerRef = useRef<HTMLDivElement>(null);

  const languages: Array<{ code: LanguageCode; label: string; native: string }> = [
    { code: 'EN', label: 'English', native: 'English' },
    { code: 'HI', label: 'Hindi', native: 'हिंदी' },
    { code: 'MR', label: 'Marathi', native: 'मराठी' },
  ];

  useEffect(() => {
    if (i18nContext?.language) {
      const candidate = i18nContext.language.toUpperCase() as LanguageCode;
      setSelected(VALID_CODES.includes(candidate) ? candidate : 'EN');
    }
  }, [i18nContext?.language]);

  useEffect(() => {
    document.documentElement.lang = selected.toLowerCase();
    document.documentElement.dir = 'ltr';
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen, selected]);

  const handleSelect = (code: LanguageCode) => {
    setSelected(code);
    i18nContext?.setLanguage(code.toLowerCase());
    localStorage.setItem('yatrio-language', code.toLowerCase());
    document.documentElement.lang = code.toLowerCase();
    document.documentElement.dir = 'ltr';
    onLanguageChange?.(code);
    setIsOpen(false);
  };

  const currentObj = languages.find((l) => l.code === selected) || languages[0];

  return (
    <div ref={containerRef} className={`relative select-none ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Select Language"
        className="flex items-center gap-1.5 h-10 px-3 rounded-xl bg-surface dark:bg-surface-2 hover:bg-surface-2 dark:hover:bg-surface-3 border border-border hover:border-border-strong text-text text-[15px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-primary shadow-1"
      >
        <Languages className="w-[18px] h-[18px] text-primary shrink-0" />
        <span className="font-bold">{currentObj.code}</span>
        <span className="text-sm text-text-3 font-medium hidden 2xl:inline">({currentObj.native})</span>
        <ChevronDown className="w-4 h-4 text-text-3 shrink-0" />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute right-0 mt-1.5 w-52 rounded-2xl bg-surface dark:bg-surface-3 border-2 border-border shadow-3 p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150"
        >
          {languages.map((lang) => {
            const isCurrent = lang.code === selected;
            return (
              <button
                key={lang.code}
                type="button"
                role="option"
                aria-selected={isCurrent}
                onClick={() => handleSelect(lang.code)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[15px] text-left border transition-all ${
                  isCurrent
                    ? 'bg-primary/15 dark:bg-primary/20 border-primary/50 text-primary font-bold shadow-1'
                    : 'border-transparent text-text hover:bg-surface-2 dark:hover:bg-surface-2'
                }`}
              >
                <div>
                  <span className="block font-semibold">{lang.label}</span>
                  <span className="text-[13px] text-text-3 font-normal">{lang.native}</span>
                </div>
                {isCurrent && (
                  <span className="w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

