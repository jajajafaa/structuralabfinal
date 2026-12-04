import React, { createContext, useContext, useEffect, useState } from 'react';

export type Language = 'id' | 'en';

const LANGUAGE_STORAGE_KEY = 'structuralab_language';

interface LanguageContextValue {
  language: Language;
  isEn: boolean;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  tr: (idText: string, enText: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function getInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'id';
  try {
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (stored === 'en' || stored === 'id') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'id';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguage] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Ignore storage access errors
    }
  }, [language]);

  const toggleLanguage = () => {
    setLanguage(prev => (prev === 'id' ? 'en' : 'id'));
  };

  const tr = (idText: string, enText: string): string => (language === 'en' ? enText : idText);

  return (
    <LanguageContext.Provider
      value={{
        language,
        isEn: language === 'en',
        setLanguage,
        toggleLanguage,
        tr
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
