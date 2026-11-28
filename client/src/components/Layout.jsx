import {translateUi} from '../lib/messages';
import {LanguagePicker} from './LanguagePicker';
import { useLayoutEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { Button, Modal } from './ui';
import {useLanguage} from '../context/LanguageContext';

export function Header() {
  const {user} = useAuth(); const [menu, setMenu] = useState(false); const location = useLocation();
  const {language} = useLanguage();
  useLayoutEffect(() => {setMenu(false);}, [location.pathname]);
  const fil = language === 'fil';
  const links = <><NavLink to="/find" lang={language}>{translateUi("Find a recipe", language)}</NavLink><NavLink to="/browse" lang={language}>{translateUi("Browse", language)}</NavLink><NavLink to="/community" lang={language}>{translateUi("Community", language)}</NavLink><NavLink to="/saved" lang={language}>{translateUi("Saved", language)}</NavLink><NavLink to="/shopping-list" lang={language}>{translateUi("Shopping list", language)}</NavLink>{user?.role === 'admin' && <NavLink to="/admin">{translateUi("Moderation", language)}</NavLink>}</>;
  const languageControl = <LanguagePicker />;
  return <><header lang={language} className={translateUi("site-header", language)}><Link className="wordmark" to="/" aria-label={translateUi("Ulamify home", language)}>ulamify.</Link><nav className="desktop-links" aria-label={translateUi("Main navigation", language)}>{links}</nav><div className="desktop-actions">{languageControl}<Button to={user ? '/my-recipes' : '/login'} variant="ghost">{user ? (translateUi("My kitchen", language)) : (translateUi("Log in", language))}</Button><Button to="/share">{translateUi("Share recipe", language)}</Button></div><Button className="menu-button" variant="ghost" onClick={() => setMenu(true)} aria-expanded={menu} aria-haspopup="dialog">{translateUi("Menu", language)}</Button></header>{menu && <Modal title="ulamify." className="menu-dialog" onClose={() => setMenu(false)}><nav className="mobile-links" aria-label={translateUi("Mobile navigation", language)}>{links}{languageControl}<Button to="/share">{translateUi("Share recipe", language)}</Button><Button to={user ? '/my-recipes' : '/login'} variant="secondary">{user ? (translateUi("My kitchen", language)) : (translateUi("Log in", language))}</Button></nav></Modal>}</>;
}
export function Footer() {
  const {language} = useLanguage(); const fil = language === 'fil';
  return <footer className="site-footer" lang={language}><div className="footer-inner"><div className="footer-brand"><Link to="/" className="wordmark">ulamify.</Link><p className="small" lang="fil">Sahog mo, ulam mo.</p></div><div className="footer-details"><p className="small">{translateUi("Cook with what you have. Share what you know.", language)}</p></div></div></footer>;
}
export function Layout() {
  const location = useLocation();
  const {language} = useLanguage();
  useLayoutEffect(() => {
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    document.getElementById('main-content')?.focus({preventScroll: true});
  }, [location.pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <a className="skip-link" href="#main-content">{translateUi("Skip to content", language)}</a>
      <Header />
      <main id="main-content" className="grow" tabIndex={-1}><Outlet /></main>
      <Footer />
    </div>
  );
}
