import {createContext, useContext, useEffect, useState} from 'react';
import {translateUi} from '../lib/messages';

const LanguageContext = createContext(null);
export function LanguageProvider({children}) {
  const [language, setLanguage] = useState(() => {
    try {return localStorage.getItem('ulamify.language') === 'fil' ? 'fil' : 'en';} catch {return 'en';}
  });
  useEffect(() => {
    document.documentElement.lang = language;
    try {localStorage.setItem('ulamify.language', language);} catch {/* The selection still works for this visit. */}
  }, [language]);
  return <LanguageContext.Provider value={{language, setLanguage}}>{children}</LanguageContext.Provider>;
}
export function useLanguage() {return useContext(LanguageContext);}
export function useText() {
  const {language} = useLanguage();
  return {language, t: (key, values) => translateUi(key, language, values)};
}
