import {createContext, useContext, useEffect, useState} from 'react';

const LanguageContext = createContext(null);
export function LanguageProvider({children}) {
  const [language, setLanguage] = useState(() => {
    try {return localStorage.getItem('ulamify.language') === 'fil' ? 'fil' : 'en';} catch {return 'en';}
  });
  useEffect(() => {try {localStorage.setItem('ulamify.language', language);} catch {/* The selection still works for this visit. */}}, [language]);
  return <LanguageContext.Provider value={{language, setLanguage}}>{children}</LanguageContext.Provider>;
}
export function useLanguage() {return useContext(LanguageContext);}
