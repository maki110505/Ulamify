import {useEffect, useRef, useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {useAuth} from '../context/AppContext';
import {useMealPlanner} from '../context/MealPlannerContext';
import {useLanguage} from '../context/LanguageContext';
import {useResource} from '../hooks/useResource';
import {Button, ErrorState, FormError, Heading, Loading, Notice} from '../components/ui';
import {MealThumbnail} from '../components/MealThumbnail';
import {calendarDays, calendarWords, dayDate, localDay, mealSlots, moveMonth, shiftDay, validDay} from '../lib/mealCalendar';
import {translatedRecipe} from '../lib/recipeTranslation';
import {money, send} from '../lib/api';

function MemberCalendar({userId}) {
  const {language} = useLanguage(); const w = calendarWords[language]; const planner = useMealPlanner();
  const locale = language === 'fil' ? 'fil-PH' : 'en-PH';
  const [params, setParams] = useSearchParams(); const today = localDay();
  const selected = validDay(params.get('date')) ? params.get('date') : today;
  const expanded = params.get('view') === 'month'; const days = calendarDays(selected, expanded);
  const supportedDays = days.filter(validDay); const from = supportedDays[0], to = supportedDays.at(-1);
  const plans = useResource('/my/meal-plans?' + new URLSearchParams({from, to}));
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null); const [undo, setUndo] = useState(null);
  const [hidden, setHidden] = useState([]); const [message, setMessage] = useState('');
  const alive = useRef(true); const agenda = useRef(null);
  useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
  useEffect(() => {const change = event => {if (event.detail?.userId === userId) {setUndo(null); plans.reload();}}; window.addEventListener('ulamify:meal-plans-changed', change); return () => window.removeEventListener('ulamify:meal-plans-changed', change);}, [plans.reload, userId]);
  useEffect(() => {if (!plans.loading && !plans.error) setHidden([]);}, [plans.data]);
  const rows = (plans.data || []).filter(row => !hidden.includes(row.id));
  const dayRows = rows.filter(row => row.date === selected);
  const dateText = new Intl.DateTimeFormat(locale, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'}).format(dayDate(selected));
  const periodText = new Intl.DateTimeFormat(locale, {month: 'long', year: 'numeric'}).format(dayDate(selected));
  function choose(day, focus = false) {
    if (!validDay(day)) return;
    setParams({date: day, ...(expanded ? {view: 'month'} : {})});
    if (focus) requestAnimationFrame(() => document.getElementById('calendar-day-' + day)?.focus());
  }
  const previous = expanded ? moveMonth(selected, -1) : shiftDay(selected, -7);
  const next = expanded ? moveMonth(selected, 1) : shiftDay(selected, 7);
  async function remove(entry) {
    if (busy) return; setBusy(true); setError(null); setMessage(''); setHidden(ids => [...ids, entry.id]);
    try {
      await send('/my/meal-plans/' + entry.id, 'DELETE', {revision: entry.revision});
      if (!alive.current) return;
      setUndo(entry.recipeId ? entry : null); setMessage('removed'); plans.reload(); agenda.current?.focus();
    } catch (error) {if (alive.current) {setHidden(ids => ids.filter(id => id !== entry.id)); setError(error); if (error.status === 409) plans.reload();}}
    finally {if (alive.current) setBusy(false);}
  }
  async function restore() {
    if (busy || !undo) return; setBusy(true); setError(null);
    try {
      await send('/my/meal-plans', 'POST', {date: undo.date, slot: undo.slot, recipeId: undo.recipeId});
      if (!alive.current) return;
      setUndo(null); setMessage('restored'); plans.reload();
    } catch (error) {if (alive.current) setError(error);}
    finally {if (alive.current) setBusy(false);}
  }
  return <>
    <section className="meal-calendar" aria-label={w.calendar}>
      <div className="meal-calendar-toolbar"><div className="meal-period"><Button variant="ghost" className="icon-button" aria-label={w.previous} disabled={!validDay(previous)} onClick={() => choose(previous)}>←</Button><h2>{periodText}</h2><Button variant="ghost" className="icon-button" aria-label={w.next} disabled={!validDay(next)} onClick={() => choose(next)}>→</Button></div><div className="row-actions"><Button variant="ghost" onClick={() => choose(today)}>{w.today}</Button><div className="meal-view-toggle" role="group" aria-label={w.name}>{['week','month'].map(view => <Button key={view} variant={expanded === (view === 'month') ? 'primary' : 'ghost'} aria-pressed={expanded === (view === 'month')} onClick={() => setParams({date: selected, ...(view === 'month' ? {view} : {})})}>{w[view]}</Button>)}</div></div></div>
      {expanded && <div className="meal-weekdays" aria-hidden="true">{days.slice(0, 7).map(day => <span key={day}>{new Intl.DateTimeFormat(locale, {weekday: 'short'}).format(dayDate(day))}</span>)}</div>}
      <div className={'meal-days ' + (expanded ? 'meal-days--month' : '')}>{days.map(day => {
        const dayMeals = rows.filter(row => row.date === day); const isToday = day === today;
        const label = new Intl.DateTimeFormat(locale, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'}).format(dayDate(day));
        return <button type="button" key={day} id={'calendar-day-' + day} disabled={!validDay(day)} className={'meal-day' + (dayDate(day).getMonth() !== dayDate(selected).getMonth() ? ' meal-day--outside' : '')} aria-pressed={selected === day} aria-current={isToday ? 'date' : undefined} aria-label={`${label}${isToday ? ', ' + w.today : ''} · ${plans.loading ? w.loading : dayMeals.length + ' ' + w.count}`} onClick={() => choose(day)} onKeyDown={event => {const offsets = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}; if (Object.hasOwn(offsets, event.key)) {event.preventDefault(); choose(shiftDay(day, offsets[event.key]), true);}}}><span className="meal-day-weekday">{new Intl.DateTimeFormat(locale, {weekday: 'short'}).format(dayDate(day))}</span><strong>{dayDate(day).getDate()}</strong><span className="meal-day-dots" aria-hidden="true">{dayMeals.map(row => <i key={row.id} />)}</span></button>;
      })}</div>
      <div className="meal-jump field"><label htmlFor="calendar-jump">{w.jump}</label><input id="calendar-jump" type="date" min="2000-01-01" max="2100-12-31" value={selected} onChange={event => choose(event.target.value)} /></div>
    </section>
    <section className="meal-agenda" aria-labelledby="meal-agenda-title">
      <header className="meal-agenda-heading"><div>{selected === today && <p className="eyebrow">{w.today}</p>}<h2 id="meal-agenda-title" ref={agenda} tabIndex={-1}>{dateText}</h2><p className="small muted">{w.planSummary}</p></div>{!plans.loading && !plans.error && dayRows.some(row => row.recipe) && <p className="meal-cost"><span className="small muted">{w.total}</span><strong>{money(dayRows.reduce((sum, row) => sum + (row.recipe?.cost || 0), 0), language)}</strong></p>}</header>
      <div className="meal-feedback"><p role="status">{w[message]}</p>{undo && <Button variant="ghost" className="text-button" disabled={busy} onClick={restore}>{w.undo}</Button>}</div>
      <FormError error={error} />{error?.status === 409 && <Button variant="secondary" onClick={plans.reload}>{w.refresh}</Button>}
      {plans.loading ? <p className="meal-loading" role="status">{w.loading}</p> : plans.error ? <ErrorState error={plans.error} retry={plans.reload} /> : <>
        {!dayRows.length && <div className="meal-day-empty"><h3>{w.empty}</h3><p className="muted">{w.emptyHelp}</p><Button onClick={() => planner.open({date: selected})}>{w.add} <span aria-hidden="true">+</span></Button></div>}
        <div className="meal-agenda-list">{mealSlots.map(slot => {
          const entry = dayRows.find(row => row.slot === slot); const recipe = entry?.recipe; const view = recipe ? translatedRecipe(recipe, language) : null;
          return <article className={'meal-agenda-row' + (!entry ? ' meal-agenda-row--empty' : '')} key={slot} aria-label={w.slots[slot]}><h3>{w.slots[slot]}</h3>{entry ? <><div className="meal-agenda-dish">{recipe && <MealThumbnail recipe={recipe} />}<div>{recipe ? <><Link to={'/recipes/' + recipe.id} lang={view.translated ? language : recipe.originalLanguage || ''}>{view.recipe.title}</Link><p className="small muted">{recipe.time} {w.minutes} · {money(recipe.cost, language)} {w.each}</p></> : <><strong>{entry.title}</strong><p className="small muted">{w.unavailable}</p></>}</div></div><div className="meal-row-actions"><Button variant="ghost" className="text-button" disabled={busy} onClick={() => planner.open({entry})}>{w.change}</Button><Button variant="ghost" className="text-button" disabled={busy} onClick={() => remove(entry)}>{w.remove}</Button></div></> : <button type="button" className="meal-empty-slot" aria-label={w.add} disabled={busy} onClick={() => planner.open({date: selected, slot})}><span className="muted">{w.notSet}</span><span>{w.add} <span aria-hidden="true">+</span></span></button>}</article>;
        })}</div><p className="small muted">{w.estimates}</p>
      </>}
    </section>
  </>;
}

export default function MealCalendar() {
  const {user, ready, authError, refreshSession} = useAuth(); const {language} = useLanguage(); const w = calendarWords[language];
  return <div className="section meal-calendar-page"><Heading eyebrow={w.eyebrow} title={w.title} description={w.intro} />{!ready ? <Loading /> : !user && authError ? <ErrorState error={authError} retry={refreshSession} /> : !user ? <Notice title={w.guest} action={<Button to="/login?next=%2Fcalendar">{w.login}</Button>}>{w.private}</Notice> : <MemberCalendar key={user.id} userId={user.id} />}</div>;
}
