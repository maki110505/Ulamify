import {useEffect, useRef, useState} from 'react';
import {useAuth, usePantry} from '../context/AppContext';
import {useLanguage} from '../context/LanguageContext';
import {useResource} from '../hooks/useResource';
import {useDebouncedValue} from '../hooks/useDebouncedValue';
import {calendarWords, localDay, mealSlots, validDay} from '../lib/mealCalendar';
import {translatedRecipe} from '../lib/recipeTranslation';
import {money, send} from '../lib/api';
import {Button, ErrorState, FormError, Loading, Modal} from './ui';
import {MealThumbnail} from './MealThumbnail';
import {RecipePagination} from './RecipePagination';

export default function ScheduleMealDialog({recipe, entry, date: initialDate, slot: initialSlot, onClose, onSaved}) {
  const {language} = useLanguage(); const w = calendarWords[language];
  const {preferences} = useAuth(); const {pantry} = usePantry();
  const [date, setDate] = useState(initialDate || entry?.date || localDay());
  const [slot, setSlot] = useState(initialSlot || entry?.slot || '');
  const [selected, setSelected] = useState(recipe || entry?.recipe || null);
  const [browsing, setBrowsing] = useState(!selected);
  const [source, setSource] = useState('recommended'); const [search, setSearch] = useState('');
  const [page, setPage] = useState(1); const term = useDebouncedValue(search);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  const choiceFocus = useRef(false);
  useEffect(() => {if (choiceFocus.current && !browsing) {choiceFocus.current = false; document.getElementById('meal-submit')?.focus();}}, [browsing, selected?.id]);
  const plans = useResource(validDay(date) ? '/my/meal-plans?' + new URLSearchParams({from: date, to: date}) : null);
  const rows = plans.data || [];
  const chosenSlot = slot || mealSlots.find(value => !rows.some(row => row.slot === value)) || 'dinner';
  const target = rows.find(row => row.slot === chosenSlot && row.id !== entry?.id);
  const prefs = preferences?.status === 'completed' ? preferences.preferences : null;
  const query = new URLSearchParams({language, page: String(page), pageSize: '6', sort: 'recent', ...(term ? {q: term} : {})});
  if (source === 'saved') query.set('scope', 'favorites');
  if (source === 'recommended') {
    if (prefs?.maxCost) query.set('maxCost', prefs.maxCost);
    if (prefs?.maxTime) query.set('maxTime', prefs.maxTime);
    if (prefs?.categories.length) query.set('categories', JSON.stringify(prefs.categories));
    if (pantry.length) {query.set('ingredients', pantry.join(',')); query.set('sort', 'match');}
  }
  const recipes = useResource(browsing ? '/recipe-summaries?' + query : null);
  const shown = selected ? translatedRecipe(selected, language) : null;
  async function submit(event) {
    event.preventDefault();
    if (busy || !selected || plans.loading || plans.error || !validDay(date) || target && !entry) return;
    setBusy(true); setError(null);
    try {
      const body = {date, slot: chosenSlot, recipeId: selected.id, ...(entry ? {revision: entry.revision, ...(target ? {swapRevision: target.revision} : {})} : {})};
      await send('/my/meal-plans' + (entry ? '/' + entry.id : ''), entry ? 'PATCH' : 'POST', body);
      onSaved({date, slot: chosenSlot, kind: entry ? 'updated' : 'saved'});
    } catch (error) {setError(error); if (error.status === 409) plans.reload();}
    finally {setBusy(false);}
  }
  return <Modal title={entry ? w.edit : w.schedule} className="meal-picker-dialog" onClose={() => {if (!busy) onClose();}}>
    <form onSubmit={submit} className="meal-picker-form">
      <p className="small muted">{w.private}</p>
      <fieldset disabled={busy} className="meal-picker-fields">
        <div className="field"><label htmlFor="meal-date">{w.date}</label><input id="meal-date" name="date" type="date" required min="2000-01-01" max="2100-12-31" value={date} onChange={event => {setDate(event.target.value); setError(null);}} /></div>
        <div className="field"><label htmlFor="meal-slot">{w.slot}</label><select id="meal-slot" name="slot" value={chosenSlot} onChange={event => {setSlot(event.target.value); setError(null);}}>{mealSlots.map(value => <option key={value} value={value}>{w.slots[value]}</option>)}</select></div>
      </fieldset>
      {plans.loading ? <p role="status" className="small muted">{w.loading}</p> : plans.error ? <ErrorState error={plans.error} retry={plans.reload} /> : target && <p className="meal-slot-warning small" role="status">{entry ? w.swapHelp : w.occupied} <strong>{target.title}</strong></p>}
      {shown && <div className="meal-chosen"><MealThumbnail recipe={selected} /><div><p className="eyebrow">{w.selected}</p><strong lang={shown.translated ? language : selected.originalLanguage || ''}>{shown.recipe.title}</strong><p className="small muted">{selected.time} {w.minutes} · {money(selected.cost, language)} {w.each}</p></div></div>}
      {selected && <Button variant="ghost" className="text-button" disabled={busy} aria-expanded={browsing} onClick={() => setBrowsing(value => !value)}>{w.changeRecipe}</Button>}
      {browsing && <section className="meal-recipe-picker" aria-label={w.choose}>
        <fieldset disabled={busy} className="meal-picker-fields">
          <div className="field"><label htmlFor="meal-source">{w.sources}</label><select id="meal-source" value={source} onChange={event => {setSource(event.target.value); setPage(1);}}><option value="recommended">{w.recommended}</option><option value="saved">{w.savedSource}</option><option value="all">{w.all}</option></select></div>
          <div className="field"><label htmlFor="meal-search">{w.search}</label><input id="meal-search" type="search" maxLength={100} value={search} onChange={event => {setSearch(event.target.value); setPage(1);}} /></div>
        </fieldset>
        {recipes.loading ? <Loading /> : recipes.error ? <ErrorState error={recipes.error} retry={recipes.reload} /> : !recipes.data?.items.length ? <p className="muted">{w.noRecipes}</p> : <><ul className="meal-picker-results">{recipes.data.items.map(item => {const view = translatedRecipe(item, language); return <li key={item.id}><button type="button" disabled={busy} aria-pressed={selected?.id === item.id} onClick={() => {choiceFocus.current = true; setSelected(item); setBrowsing(false); setError(null);}}><MealThumbnail recipe={item} small /><span><strong lang={view.translated ? language : item.originalLanguage || ''}>{view.recipe.title}</strong><span className="small muted">{item.time} {w.minutes} · {money(item.cost, language)}</span></span><span aria-hidden="true">+</span></button></li>;})}</ul><RecipePagination data={recipes.data} onPage={setPage} /></>}
      </section>}
      <FormError error={error} />{error?.status === 409 && <Button variant="secondary" onClick={() => window.location.reload()}>{w.refresh}</Button>}
      <div className="row-actions"><Button variant="secondary" onClick={onClose} disabled={busy}>{w.cancel}</Button><Button id="meal-submit" type="submit" disabled={busy || !selected || plans.loading || Boolean(plans.error) || !validDay(date) || Boolean(target && !entry)}>{busy ? w.saving : target ? w.swap : entry ? w.saveChanges : w.save}</Button></div>
    </form>
  </Modal>;
}
