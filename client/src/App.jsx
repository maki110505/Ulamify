import {useText} from './context/LanguageContext';
import { Component, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import {MealPlannerProvider} from './context/MealPlannerContext';
import { Layout } from './components/Layout';
import { Button, Notice, Loading } from './components/ui';
import Home from './pages/Home';
import Find from './pages/Find';
import Browse from './pages/Browse';
import Recipe from './pages/Recipe';
const Cooking = lazy(() => import('./pages/Cooking'));
import Account, { RequireAccount } from './pages/Account';
import { Community, MyRecipes, Profile, Saved } from './pages/Personal';
const Editor = lazy(() => import('./pages/Editor'));
const Credits = lazy(() => import('./pages/Credits'));
const ShoppingList = lazy(() => import('./pages/ShoppingList'));
const Recovery = lazy(() => import('./pages/Recovery'));
const ConfirmEmail = lazy(() => import('./pages/ConfirmEmail'));
const Admin = lazy(() => import('./pages/Admin'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const MealCalendar = lazy(() => import('./pages/MealCalendar'));
const OnboardingPreview = lazy(() => import('./pages/Onboarding').then(module => ({default: module.OnboardingPreview})));

const deferred = element => <Suspense fallback={<div className="section"><Loading /></div>}>{element}</Suspense>;
function CrashFallback() {const {t} = useText(); return <div className="section"><Notice error title={t('Something went wrong.')} action={<Button onClick={() => window.location.reload()}>{t('Reload the kitchen')}</Button>}>{t('Please try opening this page again.')}</Notice></div>;}
function NotFound() {const {t} = useText(); return <div className="section"><Notice title={t('This page isn’t on the menu.')} action={<Button to="/">{t('Back to Ulamify →')}</Button>}>{t('Let’s find you something good to cook.')}</Notice></div>;}
class ErrorBoundary extends Component {
  state = {failed: false};
  static getDerivedStateFromError() {return {failed: true};}
  componentDidCatch(error) {console.error('Ulamify could not render this page:', error);}
  render() {return this.state.failed ? <CrashFallback /> : this.props.children;}
}
function PageEffects() {
  const {pathname} = useLocation();
  const {language, t} = useText();
  useEffect(() => {
    const titles = {'/': 'Sahog mo, ulam mo.', '/preview/setup': 'Set up your kitchen', '/calendar': 'Meal calendar', '/welcome': 'Set up your kitchen', '/preferences': 'Cooking preferences', '/find': 'Find your next ulam', '/browse': 'The recipe journal', '/community': 'Community kitchen', '/shopping-list': 'Shopping list', '/saved': 'Saved recipes', '/login': 'Welcome home', '/register': 'Create an account', '/confirm-email': 'Confirm your email', '/share': 'Share your recipe', '/my-recipes': 'Your kitchen', '/admin': 'Moderation Desk', '/admin/login': 'Administrator sign-in', '/forgot-password': 'Password recovery', '/reset-password': 'Choose a new password', '/admin/forgot-password': 'Administrator recovery', '/admin/reset-password': 'Choose a new admin password'};
    document.title = pathname === '/' ? 'Ulamify' : `Ulamify — ${t(titles[pathname] || 'From our home kitchens')}`;
    const observer = new IntersectionObserver(entries => {for (const entry of entries) if (entry.isIntersecting) {entry.target.classList.add('is-visible'); observer.unobserve(entry.target);}}, {threshold: 0.08});
    document.querySelectorAll('.home-community').forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [pathname, language]);
  return null;
}
export default function App() {
  return <BrowserRouter><ErrorBoundary><PageEffects /><Routes><Route path="/preview/setup" element={deferred(<OnboardingPreview />)} /><Route path="/admin/forgot-password" element={deferred(<Recovery key="admin-forgot" admin />)} /><Route path="/admin/reset-password" element={deferred(<Recovery key="admin-reset" admin reset />)} /><Route path="/admin" element={deferred(<Admin />)} /><Route path="/admin/login" element={deferred(<Admin login />)} /><Route element={<AppProvider><MealPlannerProvider><Layout /></MealPlannerProvider></AppProvider>}><Route index element={<Home />} /><Route path="welcome" element={<RequireAccount>{deferred(<Onboarding />)}</RequireAccount>} /><Route path="preferences" element={<RequireAccount>{deferred(<Onboarding editing />)}</RequireAccount>} /><Route path="calendar" element={deferred(<MealCalendar />)} /><Route path="find" element={<Find />} /><Route path="browse" element={<Browse />} /><Route path="recipes/:id" element={<Recipe />} /><Route path="recipes/:id/cook" element={deferred(<Cooking />)} /><Route path="cooks/:id" element={<Profile />} /><Route path="community" element={<Community />} /><Route path="shopping-list" element={deferred(<ShoppingList />)} /><Route path="saved" element={<Saved />} /><Route path="login" element={<Account key="login" />} /><Route path="register" element={<Account key="register" register />} /><Route path="confirm-email" element={deferred(<ConfirmEmail />)} /><Route path="forgot-password" element={deferred(<Recovery key="member-forgot" />)} /><Route path="reset-password" element={deferred(<Recovery key="member-reset" reset />)} /><Route path="share" element={<RequireAccount>{deferred(<Editor key="new" />)}</RequireAccount>} /><Route path="recipes/:id/edit" element={<RequireAccount>{deferred(<Editor />)}</RequireAccount>} /><Route path="my-recipes" element={<RequireAccount><MyRecipes /></RequireAccount>} /><Route path="credits" element={deferred(<Credits />)} /><Route path="*" element={<NotFound />} /></Route></Routes></ErrorBoundary></BrowserRouter>;
}
