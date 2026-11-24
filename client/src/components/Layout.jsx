import { useLayoutEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { Button, Modal } from './ui';
import {useLanguage} from '../context/LanguageContext';

export function Header() {
  const {user} = useAuth(); const [menu, setMenu] = useState(false); const location = useLocation();
  const {language, setLanguage} = useLanguage();
  useLayoutEffect(() => {setMenu(false);}, [location.pathname]);
  const fil = language === 'fil';
  const links = <><NavLink to="/find" lang={language}>{fil ? 'Maghanap ng recipe' : 'Find a recipe'}</NavLink><NavLink to="/browse" lang={language}>{fil ? 'Mga recipe' : 'Browse'}</NavLink><NavLink to="/community" lang={language}>{fil ? 'Komunidad' : 'Community'}</NavLink><NavLink to="/saved" lang={language}>{fil ? 'Mga naka-save' : 'Saved'}</NavLink><NavLink to="/shopping-list" lang={language}>{fil ? 'Listahan ng bibilhin' : 'Shopping list'}</NavLink>{user?.role === 'admin' && <NavLink to="/admin">Moderation</NavLink>}</>;
  const languageControl = <label className="language-control"><span>Language / Wika</span><select aria-label="Language / Wika" value={language} onChange={event => setLanguage(event.target.value)}><option value="en">English</option><option value="fil" lang="fil">Filipino (preview)</option></select></label>;
  return <><header className={fil ? "site-header site-header--fil" : "site-header"}><Link className="wordmark" to="/" aria-label="Ulamify home">ulamify.</Link><nav className="desktop-links" aria-label="Main navigation">{links}</nav><div className="desktop-actions">{languageControl}<Button to={user ? '/my-recipes' : '/login'} variant="ghost">{user ? (fil ? 'Aking kusina' : 'My kitchen') : (fil ? 'Mag-log in' : 'Log in')}</Button><Button to="/share">{fil ? 'Ibahagi ang recipe' : 'Share recipe'}</Button></div><Button className="menu-button" variant="ghost" onClick={() => setMenu(true)} aria-expanded={menu} aria-haspopup="dialog">{fil ? 'Menu' : 'Menu'}</Button></header>{menu && <Modal title="ulamify." className="menu-dialog" onClose={() => setMenu(false)}><nav className="mobile-links" aria-label="Mobile navigation">{links}{languageControl}<Button to="/share">{fil ? 'Ibahagi ang recipe' : 'Share recipe'}</Button><Button to={user ? '/my-recipes' : '/login'} variant="secondary">{user ? (fil ? 'Aking kusina' : 'My kitchen') : (fil ? 'Mag-log in' : 'Log in')}</Button></nav></Modal>}</>;
}
export function Footer() {
  const {language} = useLanguage(); const fil = language === 'fil';
  return <footer className="site-footer"><div className="footer-inner"><div className="footer-brand"><Link to="/" className="wordmark">ulamify.</Link><p className="small">Sahog mo, ulam mo.</p></div><div className="footer-details"><p className="small">{fil ? 'Magluto gamit ang mayroon ka. Ibahagi ang iyong nalalaman.' : 'Cook with what you have. Share what you know.'}</p></div></div></footer>;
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
      <a className="skip-link" href="#main-content">{language === 'fil' ? 'Lumaktaw sa nilalaman' : 'Skip to content'}</a>
      <Header />
      <main id="main-content" className="grow" tabIndex={-1}><Outlet /></main>
      <Footer />
    </div>
  );
}
