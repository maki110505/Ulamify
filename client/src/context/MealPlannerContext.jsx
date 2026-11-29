import {createContext, lazy, Suspense, useContext, useEffect, useRef, useState} from 'react';
import {Link, useLocation, useNavigate} from 'react-router-dom';
import {useAuth} from './AppContext';
import {useLanguage} from './LanguageContext';
import {Button, Loading} from '../components/ui';
import {calendarWords} from '../lib/mealCalendar';
const ScheduleDialog = lazy(() => import('../components/ScheduleMealDialog'));
const MealPlannerContext = createContext(null);

export function MealPlannerProvider({children}) {
  const {user} = useAuth(); const navigate = useNavigate(); const location = useLocation();
  const [request, setRequest] = useState(null); const owner = useRef(user?.id); owner.current = user?.id;
  const [notice, setNotice] = useState(null); const {language} = useLanguage(); const w = calendarWords[language];
  useEffect(() => {setNotice(null);}, [user?.id]);
  useEffect(() => {setRequest(null);}, [user?.id, location.pathname]);
  const open = options => {
    if (!user) {navigate('/login?next=' + encodeURIComponent(location.pathname + location.search)); return;}
    setRequest({...options, userId: user.id});
  };
  return <MealPlannerContext.Provider value={{open}}>{children}{request && request.userId === user?.id && <Suspense fallback={<Loading />}><ScheduleDialog key={request.userId + (request.entry?.id || '')} {...request} onClose={() => setRequest(null)} onSaved={data => {
    if (owner.current !== request.userId) return;
    setRequest(null); setNotice({...data, userId: request.userId}); window.dispatchEvent(new CustomEvent('ulamify:meal-plans-changed', {detail: {userId: request.userId, ...data}}));
  }} /></Suspense>}{notice && notice.userId === user?.id && <div className="meal-confirmation"><p role="status">{w[notice.kind]}</p><Link to={'/calendar?date=' + notice.date} onClick={() => setNotice(null)}>{w.view} →</Link><button type="button" className="icon-button" aria-label={language === 'fil' ? 'Isara ang abiso' : 'Dismiss notification'} onClick={() => setNotice(null)}>×</button></div>}</MealPlannerContext.Provider>;
}
export const useMealPlanner = () => useContext(MealPlannerContext);
export function ScheduleMealButton({recipe}) {
  const planner = useMealPlanner(); const {language} = useLanguage();
  return <Button variant="ghost" className="text-button meal-schedule-button" onClick={() => planner.open({recipe})}>{calendarWords[language].schedule}</Button>;
}
