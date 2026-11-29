import { createContext, useContext, useEffect, useState, useCallback, useRef, startTransition } from 'react';
import { api, send } from '../lib/api';
import { useNavigate } from 'react-router-dom';
const AuthContext = createContext(null);
const PantryContext = createContext(null);
export const normalize = (input, aliases = {}) => {
  const value = input.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
  return Object.hasOwn(aliases, value) ? aliases[value] : value;
};
export const examplePantry = ['chicken', 'garlic', 'soy sauce', 'vinegar', 'bay leaves', 'pepper'];

export function AppProvider({children}) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState(null);
  const authVersion = useRef(0);
  const sessionRequest = useRef(0);
  const activeUserId = useRef(null);
  const favoritesVersion = useRef(0);
  const [shelf, setShelf] = useState({userId: null, rows: [], loading: false, error: null});
  const [ingredientAliases, setIngredientAliases] = useState({});
  const [aliasesReady, setAliasesReady] = useState(false);
  const canonical = useCallback(value => normalize(value, ingredientAliases), [ingredientAliases]);
  const [pantry, setPantryState] = useState(() => {
    try {
      const value = JSON.parse(localStorage.getItem('ulamify.pantry') || '[]');
      return Array.isArray(value) ? [...new Set(value.filter(v => typeof v === 'string' && v.length <= 100).map(v => normalize(v)))].slice(0, 50) : [];
    } catch {return [];}
  });
  const setPantry = useCallback(value => setPantryState(current => {
    const next = typeof value === 'function' ? value(current) : value;
    return [...new Set(next.filter(v => typeof v === 'string').map(canonical).filter(v => v && v.length <= 100))].slice(0, 50);
  }), [canonical]);
  const refreshSession = useCallback(async () => {
    const version = authVersion.current;
    const request = ++sessionRequest.current;
    try {
      const next = await api('/auth/me');
      if (version === authVersion.current && request === sessionRequest.current) {setUser(next); setAuthError(null);}
    } catch (error) {if (version === authVersion.current && request === sessionRequest.current) setAuthError(error);}
    finally {if (version === authVersion.current && request === sessionRequest.current) setReady(true);}
  }, []);
  useEffect(() => {
    refreshSession();
    window.addEventListener('focus', refreshSession);
    window.addEventListener('ulamify:unauthorized', refreshSession);
    return () => {
      authVersion.current++;
      window.removeEventListener('focus', refreshSession);
      window.removeEventListener('ulamify:unauthorized', refreshSession);
    };
  }, [refreshSession]);
  useEffect(() => {try {localStorage.setItem('ulamify.pantry', JSON.stringify(pantry));} catch {/* Pantry works without storage. */}}, [pantry]);
  useEffect(() => {
    const controller = new AbortController();
    api('/ingredients/aliases', {signal: controller.signal}).then(dictionary => {
      if (controller.signal.aborted) return;
      setIngredientAliases(dictionary);
      setPantry(current => [...new Set(current.map(value => normalize(value, dictionary)))]);
    }).catch(() => {/* Finder requests still resolve aliases on the server. */})
      .finally(() => {if (!controller.signal.aborted) setAliasesReady(true);});
    return () => controller.abort();
  }, []);
  const userId = user?.id;
  activeUserId.current = userId;
  const refreshFavorites = useCallback(async () => {
    if (!userId || activeUserId.current !== userId) return;
    const version = ++favoritesVersion.current;
    setShelf(current => ({...current, userId, loading: true, error: null}));
    try {
      const rows = await api('/favorite-ids');
      if (activeUserId.current === userId && version === favoritesVersion.current) setShelf({userId, rows, loading: false, error: null});
    } catch (error) {
      if (activeUserId.current === userId && version === favoritesVersion.current) setShelf(current => ({...current, userId, loading: false, error}));
      throw error;
    }
  }, [userId]);
  useEffect(() => {
    const controller = new AbortController();
    const version = ++favoritesVersion.current;
    if (!userId) {setShelf({userId: null, rows: [], loading: false, error: null}); return;}
    setShelf({userId, rows: [], loading: true, error: null});
    api('/favorite-ids', {signal: controller.signal}).then(rows => {
      if (!controller.signal.aborted && version === favoritesVersion.current) setShelf({userId, rows, loading: false, error: null});
    }).catch(error => {
      if (!controller.signal.aborted && version === favoritesVersion.current) setShelf({userId, rows: [], loading: false, error});
    });
    return () => controller.abort();
  }, [userId]);
  const favorites = shelf.userId === userId ? shelf.rows : [];
  const favoritesLoading = Boolean(userId) && (shelf.userId !== userId || shelf.loading);
  const favoritesError = shelf.userId === userId ? shelf.error : null;
  const authenticate = async (kind, values) => {
    const version = ++authVersion.current;
    try {
      const next = await send('/auth/' + kind, 'POST', values);
      if (version === authVersion.current) {authVersion.current++; setUser(next); setAuthError(null); setReady(true);}
      return next;
    } finally {if (version === authVersion.current) {authVersion.current++; setReady(true);}}
  };
  const updateProfile = async values => {
    const version = ++authVersion.current;
    const next = await send('/users/me', 'PATCH', values);
    if (version === authVersion.current) {authVersion.current++; setUser(next);}
    return next;
  };
  const logout = async () => {
    await send('/auth/logout', 'POST');
    authVersion.current++;
    startTransition(() => {
      navigate('/', {replace: true});
      setUser(null); setAuthError(null);
      setShelf({userId: null, rows: [], loading: false, error: null});
    });
  };
  const toggleFavorite = async recipe => {
    const saved = favorites.some(r => r.id === recipe.id);
    await send('/favorites/' + encodeURIComponent(recipe.id), saved ? 'DELETE' : 'POST');
    if (activeUserId.current !== userId) return;
    favoritesVersion.current++;
    setShelf(current => ({userId, loading: false, error: null,
      rows: saved ? current.rows.filter(r => r.id !== recipe.id) : [...current.rows.filter(r => r.id !== recipe.id), recipe]}));
  };
  const addIngredient = value => {
    const ingredient = canonical(value);
    if (ingredient && ingredient.length <= 100) setPantry(current => current.includes(ingredient) ? current : [...current, ingredient].slice(0, 50));
  };
  return <AuthContext.Provider value={{user, ready, authError, refreshSession, authenticate, updateProfile, logout,
    favorites, favoritesLoading, favoritesError, toggleFavorite, refreshFavorites}}>
    <PantryContext.Provider value={{pantry, setPantry, addIngredient, normalize: canonical, aliasesReady,
      removeIngredient: value => setPantry(current => current.filter(i => i !== value))}}>{children}</PantryContext.Provider>
  </AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
export const usePantry = () => useContext(PantryContext);
