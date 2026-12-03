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
function storedPantry() {
  try {
    const value = JSON.parse(localStorage.getItem('ulamify.pantry') || '[]');
    return {owner: localStorage.getItem('ulamify.pantry.owner') || '', names: Array.isArray(value) ? [...new Set(value.filter(v => typeof v === 'string' && v.length <= 100).map(v => normalize(v)))].slice(0, 50) : []};
  } catch {return {owner: '', names: []};}
}

export function AppProvider({children}) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState(null);
  const authVersion = useRef(0);
  const sessionRequest = useRef(0);
  const activeUserId = useRef(null);
  const favoritesVersion = useRef(0);
  const preferencesVersion = useRef(0);
  const appliedPreferences = useRef(null);
  const [preferenceState, setPreferenceState] = useState({userId: null, data: null, loading: false, error: null});
  const [shelf, setShelf] = useState({userId: null, rows: [], loading: false, error: null});
  const [ingredientAliases, setIngredientAliases] = useState({});
  const [aliasesReady, setAliasesReady] = useState(false);
  const canonical = useCallback(value => normalize(value, ingredientAliases), [ingredientAliases]);
  const [pantry, setPantryState] = useState(() => {const saved = storedPantry(); return saved.owner ? [] : saved.names;});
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
  const refreshPreferences = useCallback(async () => {
    if (!userId || activeUserId.current !== userId) return;
    const version = ++preferencesVersion.current;
    setPreferenceState(current => ({...current, userId, loading: true, error: null}));
    try {
      const data = await api('/my/preferences');
      if (activeUserId.current === userId && version === preferencesVersion.current) setPreferenceState({userId, data, loading: false, error: null});
      return data;
    } catch (error) {
      if (activeUserId.current === userId && version === preferencesVersion.current) setPreferenceState({userId, data: null, loading: false, error});
      throw error;
    }
  }, [userId]);
  useEffect(() => {
    const controller = new AbortController(); const version = ++preferencesVersion.current;
    if (appliedPreferences.current && appliedPreferences.current !== userId) {setPantryState([]); appliedPreferences.current = null;}
    if (!userId) {setPreferenceState({userId: null, data: null, loading: false, error: null}); return;}
    setPreferenceState({userId, data: null, loading: true, error: null});
    api('/my/preferences', {signal: controller.signal}).then(data => {
      if (controller.signal.aborted || version !== preferencesVersion.current) return;
      setPreferenceState({userId, data, loading: false, error: null});
      if (data.status === 'completed') {
        const saved = storedPantry();
        setPantryState(saved.owner === userId ? saved.names : data.preferences.pantry);
        appliedPreferences.current = userId;
      }
    }).catch(error => {if (!controller.signal.aborted && version === preferencesVersion.current) setPreferenceState({userId, data: null, loading: false, error});});
    return () => controller.abort();
  }, [userId]);
  const preferences = preferenceState.userId === userId ? preferenceState.data : null;
  const preferencesLoading = Boolean(userId) && (preferenceState.userId !== userId || preferenceState.loading);
  useEffect(() => {
    // Do not reveal or overwrite an account's working pantry until its session is checked.
    if (!ready || preferencesLoading || authError) return;
    try {
      localStorage.setItem('ulamify.pantry', JSON.stringify(pantry));
      if (userId && appliedPreferences.current === userId) localStorage.setItem('ulamify.pantry.owner', userId);
      else localStorage.removeItem('ulamify.pantry.owner');
    } catch {/* The working pantry remains usable without browser storage. */}
  }, [pantry, ready, preferencesLoading, userId, authError]);
  const savePreferences = useCallback(async values => {
    const account = userId;
    if (!account || activeUserId.current !== account) throw new Error('Log in to continue.');
    const version = ++preferencesVersion.current;
    const data = await send('/my/preferences', 'PUT', values);
    if (activeUserId.current !== account) throw new Error('Log in to continue.');
    if (version === preferencesVersion.current) setPreferenceState({userId: account, data, loading: false, error: null});
    if (values.action === 'complete') {setPantryState(data.preferences.pantry); appliedPreferences.current = account;}
    return data;
  }, [userId]);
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
      if (version === authVersion.current) {authVersion.current++; setUser(next.verificationRequired ? null : next); setAuthError(null); setReady(true);}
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
    preferences, preferencesLoading, preferencesError: preferenceState.userId === userId ? preferenceState.error : null, refreshPreferences, savePreferences,
    favorites, favoritesLoading, favoritesError, toggleFavorite, refreshFavorites}}>
    <PantryContext.Provider value={{pantry, setPantry, addIngredient, normalize: canonical, aliasesReady,
      removeIngredient: value => setPantry(current => current.filter(i => i !== value))}}>{children}</PantryContext.Provider>
  </AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
export const usePantry = () => useContext(PantryContext);
