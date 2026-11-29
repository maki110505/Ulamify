import {translateUi} from '../lib/messages';
import {LanguagePicker} from './LanguagePicker';
import { useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { Button, Modal } from './ui';
import {useLanguage} from '../context/LanguageContext';
import {setupWords} from '../lib/setupLanguage';
import {translateMessage, messageLanguage} from '../lib/formLanguage';

const destinations = [
  {to: '/find', name: 'Find a recipe', en: 'Find', fil: 'Hanap', icon: 'M21 21l-4.4-4.4M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0Z'},
  {to: '/browse', name: 'Browse', en: 'Browse', fil: 'Mga recipe', icon: 'M12 5v16M12 5C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 1Z'},
  {to: '/community', name: 'Community', en: 'Community', fil: 'Komunidad', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'},
  {to: '/saved', name: 'Saved', en: 'Saved', fil: 'Naka-save', icon: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z'},
  {to: '/calendar', name: 'Meal calendar', en: 'Calendar', fil: 'Plano', icon: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 14h2M14 14h2M8 18h2'},
  {to: '/shopping-list', name: 'Shopping list', en: 'List', fil: 'Listahan', icon: 'm3 9 2 11h14l2-11H3ZM8 9l4-7 4 7M9 13v3M15 13v3'},
];

function MobileNavigation() {
  const {language} = useLanguage();
  const nav = useRef(null);
  useLayoutEffect(() => {
    // Measure the real height, including wrapped labels, zoom and the phone safe area.
    const update = () => document.documentElement.style.setProperty('--mobile-nav-height', `${Math.ceil(nav.current?.getBoundingClientRect().height || 0)}px`);
    const observer = new ResizeObserver(update);
    observer.observe(nav.current); update();
    return () => {observer.disconnect(); document.documentElement.style.removeProperty('--mobile-nav-height');};
  }, []);
  return <nav ref={nav} className="mobile-bottom-nav" aria-label={translateUi('Mobile navigation', language)} lang={language}>
    {destinations.map(item => {
      const label = item[language]; const full = translateUi(item.name, language);
      return <NavLink key={item.to} to={item.to} aria-label={label === full ? full : `${label} — ${full}`}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={item.icon} /></svg>
        <span>{label}</span>
      </NavLink>;
    })}
  </nav>;
}

export function Header() {
  const {user} = useAuth(); const [menu, setMenu] = useState(false); const location = useLocation();
  const {language} = useLanguage();
  useLayoutEffect(() => {setMenu(false);}, [location.pathname]);
  const fil = language === 'fil';
  const links = <>{destinations.map(item => <NavLink className="menu-primary-link" key={item.to} to={item.to} lang={language}>{translateUi(item.name, language)}</NavLink>)}{user?.role === 'admin' && <NavLink to="/admin">{translateUi("Moderation", language)}</NavLink>}</>;
  const languageControl = <LanguagePicker />;
  return <><header lang={language} className={translateUi("site-header", language)}><Link className="wordmark" to="/" aria-label={translateUi("Ulamify home", language)}>ulamify.</Link><nav className="desktop-links" aria-label={translateUi("Main navigation", language)}>{links}</nav><div className="desktop-actions">{languageControl}<Button to={user ? '/my-recipes' : '/login'} variant="ghost">{user ? (translateUi("My kitchen", language)) : (translateUi("Log in", language))}</Button><Button to="/share">{translateUi("Share recipe", language)}</Button></div><Button className="menu-button" variant="ghost" onClick={() => setMenu(true)} aria-expanded={menu} aria-haspopup="dialog">{translateUi("Menu", language)}</Button></header>{menu && <Modal title="ulamify." className="menu-dialog" onClose={() => setMenu(false)}><nav className="mobile-links" aria-label={translateUi("Mobile navigation", language)}>{links}{languageControl}{user && <Button to="/preferences" variant="ghost">{setupWords[language].settings}</Button>}<Button to="/share">{translateUi("Share recipe", language)}</Button><Button to={user ? '/my-recipes' : '/login'} variant="secondary">{user ? (translateUi("My kitchen", language)) : (translateUi("Log in", language))}</Button></nav></Modal>}</>;
}
export function Footer() {
  const {language} = useLanguage(); const fil = language === 'fil';
  return <footer className="site-footer" lang={language}><div className="footer-inner"><div className="footer-brand"><Link to="/" className="wordmark">ulamify.</Link><p className="small" lang="fil">Sahog mo, ulam mo.</p></div><div className="footer-details"><p className="small">{translateUi("Cook with what you have. Share what you know.", language)}</p></div></div></footer>;
}
function SetupReminder() {
  const {preferences, savePreferences} = useAuth(); const {language} = useLanguage(); const w = setupWords[language];
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  if (!preferences?.eligible || preferences.status !== 'pending') return null;
  async function skip() {
    if (busy) return; setBusy(true); setError(null);
    try {await savePreferences({action: 'skip', revision: preferences.revision, step: preferences.step, choices: preferences.draft});}
    catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <aside className="setup-reminder"><div><strong>{w.resume}</strong><p className="small">{w.resumeHelp}</p>{error && <p className="field-error" role="alert" lang={messageLanguage(error.message, language)}>{translateMessage(error.message, language)}</p>}</div><Button to="/welcome" variant="secondary">{w.continue}</Button><button className="text-button" onClick={skip} disabled={busy}>{busy ? w.saving : w.skip}</button></aside>;
}
export function Layout() {
  const location = useLocation();
  const {language} = useLanguage();
  useLayoutEffect(() => {
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    document.getElementById('main-content')?.focus({preventScroll: true});
  }, [location.pathname]);
  if (['/welcome', '/preferences'].includes(location.pathname)) return <div className="app-shell setup-layout"><a className="skip-link" href="#main-content">{translateUi('Skip to content', language)}</a><main id="main-content" tabIndex={-1}><Outlet /></main></div>;
  return (
    <div className="app-shell flex min-h-dvh flex-col">
      <a className="skip-link" href="#main-content">{translateUi("Skip to content", language)}</a>
      <Header />
      <SetupReminder />
      <main id="main-content" className="grow" tabIndex={-1}><Outlet /></main>
      <Footer />
      <MobileNavigation />
    </div>
  );
}
