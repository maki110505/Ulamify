import { useLayoutEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { Button, Modal } from './ui';

export function Header() {
  const {user} = useAuth(); const [menu, setMenu] = useState(false); const location = useLocation();
  useLayoutEffect(() => {setMenu(false);}, [location.pathname]);
  const links = <><NavLink to="/find">Find a recipe</NavLink><NavLink to="/browse">Browse</NavLink><NavLink to="/community">Community</NavLink><NavLink to="/saved">Saved</NavLink><NavLink to="/shopping-list">Shopping list</NavLink>{user?.role === 'admin' && <NavLink to="/admin">Moderation</NavLink>}</>;
  return <><header className="site-header"><Link className="wordmark" to="/" aria-label="Ulamify home">ulamify.</Link><nav className="desktop-links" aria-label="Main navigation">{links}</nav><div className="desktop-actions"><Button to={user ? '/my-recipes' : '/login'} variant="ghost">{user ? 'My kitchen' : 'Log in'}</Button><Button to="/share">Share recipe</Button></div><Button className="menu-button" variant="ghost" onClick={() => setMenu(true)} aria-expanded={menu} aria-haspopup="dialog">Menu</Button></header>{menu && <Modal title="ulamify." className="menu-dialog" onClose={() => setMenu(false)}><nav className="mobile-links" aria-label="Mobile navigation">{links}<Button to="/share">Share recipe</Button><Button to={user ? '/my-recipes' : '/login'} variant="secondary">{user ? 'My kitchen' : 'Log in'}</Button></nav></Modal>}</>;
}
export function Footer() {
  return <footer className="site-footer"><div className="footer-inner"><div className="footer-brand"><Link to="/" className="wordmark">ulamify.</Link><p className="small">Sahog mo, ulam mo.</p></div><div className="footer-details"><p className="small">Cook with what you have. Share what you know.</p></div></div></footer>;
}
export function Layout() {
  const location = useLocation();
  useLayoutEffect(() => {
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    document.getElementById('main-content')?.focus({preventScroll: true});
  }, [location.pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header />
      <main id="main-content" className="grow" tabIndex={-1}><Outlet /></main>
      <Footer />
    </div>
  );
}
