import { Component, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Layout } from './components/Layout';
import { Button, Notice } from './components/ui';
import Home from './pages/Home';
import Find from './pages/Find';
import Browse from './pages/Browse';
import Recipe from './pages/Recipe';
import Cooking from './pages/Cooking';
import Account, { RequireAccount } from './pages/Account';
import { Community, MyRecipes, Profile, Saved } from './pages/Personal';
import Editor from './pages/Editor';
import Credits from './pages/Credits';
import Admin from './pages/Admin';

class ErrorBoundary extends Component {
  state = {failed: false};
  static getDerivedStateFromError() {return {failed: true};}
  componentDidCatch(error) {console.error('Ulamify could not render this page:', error);}
  render() {return this.state.failed ? <div className="section"><Notice error title="Something went wrong." action={<Button onClick={() => window.location.reload()}>Reload the kitchen</Button>}>Please try opening this page again.</Notice></div> : this.props.children;}
}
function PageEffects() {
  const {pathname} = useLocation();
  useEffect(() => {
    const titles = {'/': 'Sahog mo, ulam mo.', '/find': 'Find your next ulam', '/browse': 'The recipe journal', '/community': 'Community kitchen', '/saved': 'Saved recipes', '/login': 'Welcome home', '/register': 'Come on in', '/share': 'Share your recipe', '/my-recipes': 'Your kitchen', '/admin': 'Administration'};
    document.title = `Ulamify — ${titles[pathname] || 'From our home kitchens'}`;
    const observer = new IntersectionObserver(entries => {for (const entry of entries) if (entry.isIntersecting) {entry.target.classList.add('is-visible'); observer.unobserve(entry.target);}}, {threshold: 0.08});
    document.querySelectorAll('.home-community').forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [pathname]);
  return null;
}
export default function App() {
  return <BrowserRouter><AppProvider><ErrorBoundary><PageEffects /><Routes><Route element={<Layout />}><Route index element={<Home />} /><Route path="find" element={<Find />} /><Route path="browse" element={<Browse />} /><Route path="recipes/:id" element={<Recipe />} /><Route path="recipes/:id/cook" element={<Cooking />} /><Route path="cooks/:id" element={<Profile />} /><Route path="community" element={<Community />} /><Route path="saved" element={<Saved />} /><Route path="login" element={<Account key="login" />} /><Route path="register" element={<Account key="register" register />} /><Route path="share" element={<RequireAccount><Editor key="new" /></RequireAccount>} /><Route path="recipes/:id/edit" element={<RequireAccount><Editor /></RequireAccount>} /><Route path="my-recipes" element={<RequireAccount><MyRecipes /></RequireAccount>} /><Route path="admin" element={<RequireAccount><Admin /></RequireAccount>} /><Route path="credits" element={<Credits />} /><Route path="*" element={<div className="section"><Notice title="This page isn’t on the menu." action={<Button to="/">Back to Ulamify →</Button>}>Let’s find you something good to cook.</Notice></div>} /></Route></Routes></ErrorBoundary></AppProvider></BrowserRouter>;
}
