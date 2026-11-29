import {RecipePagination} from '../components/RecipePagination';
import {useEffect} from 'react';
import { useRef, useState } from 'react';
import {useText} from '../context/LanguageContext';
import {interfaceWords} from '../lib/interfaceWords';
import {ingredientLabel} from '../lib/ingredientLabels';
import { useSearchParams } from 'react-router-dom';
import { useAuth, usePantry, examplePantry } from '../context/AppContext';
import {setupWords} from '../lib/setupLanguage';
import { PantryInput } from '../components/PantryInput';
import { RecipeRow } from '../components/RecipeRow';
import { Button, Heading, Loading, ErrorState, Notice } from '../components/ui';
import { useResource } from '../hooks/useResource';
import { useSearchLog } from '../hooks/useSearchLog';

export default function Find() {
  const {language, t} = useText(); const w = interfaceWords[language];
  const {pantry, setPantry, removeIngredient, aliasesReady} = usePantry();
  const {preferences} = useAuth(); const setup = setupWords[language];
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const input = useRef(null);
  const personalized = preferences?.status === 'completed' && params.get('personalized') !== '0';
  const saved = personalized ? preferences.preferences : null;
  const budget = params.has('maxCost') ? params.get('maxCost') : String(saved?.maxCost ?? '');
  const time = params.has('maxTime') ? params.get('maxTime') : String(saved?.maxTime ?? '');
  const category = params.get('category') || '';
  const sort = params.get('sort') || (!pantry.length && saved?.goals.includes('budget') ? 'cost' : !pantry.length && saved?.goals.includes('discover') ? 'recent' : 'match');
  const categories = useResource('/categories');
  const page = params.get('page') || '1';
  const pageHeading = useRef(null); const moveFocus = useRef(false);
  const pantryKey = JSON.stringify(pantry);
  const previousPantry = useRef(pantryKey);
  useEffect(() => {
    if (previousPantry.current === pantryKey) return;
    previousPantry.current = pantryKey;
    // A filter action can update the pantry and URL together. Read committed history,
    // so resetting its page cannot overwrite that action with an older query string.
    const next = new URLSearchParams(window.location.search);
    if (next.has('page')) {next.delete('page'); setParams(next, {replace: true});}
  }, [pantryKey, setParams]);
  const query = new URLSearchParams({sort, page, language});
  if (pantry.length) query.set('ingredients', pantry.join(','));
  if (budget) query.set('maxCost', budget);
  if (time) query.set('maxTime', time);
  if (category) query.set('category', category);
  if (!params.has('category') && saved?.categories.length) query.set('categories', JSON.stringify(saved.categories));
  const result = useResource(`/recipe-summaries?${query}`);
  const searchLog = useSearchLog(pantry, aliasesReady && !result.loading && !result.error);
  const count = result.data?.total || 0;
  const rows = result.data?.items || [];
  useEffect(() => {if (!result.loading && moveFocus.current) {pageHeading.current?.focus(); moveFocus.current = false;}}, [result.loading]);
  const resultTitle = t(result.loading ? "Finding your next ulam…" : result.error ? "Recipe matches" : count === 1 ? "{count} recipe to try" : "{count} recipes to try", {count});
  function filter(key, value) {
    setParams(current => {
      const next = new URLSearchParams(current); next.delete('page');
      if (value || personalized) next.set(key, value); else next.delete(key);
      return next;
    }, {replace: true});
  }
  function remove(name) {
    removeIngredient(name);
    setAnnouncement({kind: 'removed', name});
    input.current?.focus();
  }
  function clear() {
    setPantry([]);
    setAnnouncement({kind: "cleared"});
    input.current?.focus();
  }
  return <div className="section finder-page">
    <Heading eyebrow={w.finderEyebrow} title={w.finderTitle} description={w.finderHelp} />
    {personalized && <div className="preferences-summary"><strong>{setup.preferred}</strong>{!params.has('category') && saved.categories.length > 0 && <p className="small">{setup.preferredCategories}: {saved.categories.map(name => t(name)).join(', ')}</p>}<div className="row-actions"><Button to="/preferences" variant="ghost" className="text-button">{setup.change}</Button><Button variant="ghost" className="text-button" onClick={() => {setParams({personalized: '0'}); setPantry([]);}}>{setup.all}</Button>{saved.goals.includes('share') && <Button to="/share" variant="secondary">{setup.share}</Button>}</div></div>}
    {!personalized && preferences?.status === 'completed' && <Button variant="ghost" className="text-button" onClick={() => {setPantry(preferences.preferences.pantry); setParams({});}}>{setup.apply}</Button>}
    <div className="pantry-workspace">
      <aside className="pantry-panel">
        <h2 className="eyebrow">{w.pantry} · {pantry.length}</h2>
        <PantryInput inputRef={input} onAdded={setAnnouncement} />
        <p className="small pantry-feedback" role="status" aria-atomic="true">{typeof announcement === "string" ? announcement : (announcement.name ? ingredientLabel(announcement.name, language) + " " : "") + w[announcement.kind]}</p>
        <hr />
        <div className="pantry-chips">{pantry.map(name => <button key={name} className="ingredient-chip" onClick={() => remove(name)} aria-label={`${w.remove} ${ingredientLabel(name, language)}`}>
          <span>{ingredientLabel(name, language)}</span><span aria-hidden="true">×</span>
        </button>)}</div>
        {pantry.length ? <Button variant="ghost" className="text-button" onClick={clear}>{w.clear}</Button> : <>
          <p className="muted small">{w.pantryEmpty}</p>
          <Button variant="secondary" onClick={() => {setPantry(examplePantry); setAnnouncement({kind: "exampleAdded"}); input.current?.focus();}}>{w.example}</Button>
        </>}
        <hr />
        <Button className="filter-toggle" variant="secondary" onClick={() => setFiltersOpen(v => !v)} aria-expanded={filtersOpen} aria-controls="pantry-filters">{w.filter}</Button>
        <div id="pantry-filters" className={`pantry-filters ${filtersOpen ? 'is-open' : ''}`}>
          <h3 className="eyebrow">{w.narrow}</h3>
          <p className="small muted">{w.filterHelp}</p>
          <div className="field"><label htmlFor="budget">{w.budget}</label><select id="budget" value={budget} onChange={e => filter('maxCost', e.target.value)}>
            <option value="">{w.anyBudget}</option>{[100,150,200,300].map(value => <option value={value} key={value}>₱{value} {w.orLess}</option>)}
          </select></div>
          <div className="field"><label htmlFor="time">{w.maxTime}</label><select id="time" value={time} onChange={e => filter('maxTime', e.target.value)}>
            <option value="">{w.anyTime}</option>{[20,30,45,60].map(value => <option value={value} key={value}>{value} {w.minutes}</option>)}
          </select></div>
          <div className="field"><label htmlFor="category">{w.category}</label><select id="category" value={category} onChange={e => filter('category', e.target.value)}>
            <option value="">{w.categories}</option>{[...new Set([...(categories.data || []), category].filter(Boolean))].map(value => <option key={value} value={value}>{t(value)}</option>)}
          </select>{categories.error && <button className="text-button small" onClick={categories.reload}>{w.retryCategories}</button>}</div>
          {(budget || time || category || saved?.categories.length) && <Button variant="ghost" className="text-button" onClick={() => setParams({personalized: '0', ...(sort !== 'match' ? {sort} : {})}, {replace: true})}>{w.reset}</Button>}
        </div>
        <p className="muted small">{w.quantities}</p>
      </aside>
      <section className="recipe-results" aria-labelledby="result-title">
        <div className="results-heading"><h2 id="result-title" ref={pageHeading} tabIndex={-1}>{resultTitle}</h2>
          <div className="sort-field"><label htmlFor="sort">{w.sort}</label><select id="sort" value={sort} onChange={e => filter('sort', e.target.value)}>
            <option value="match">{w.match}</option><option value="rating">{w.rated}</option><option value="time">{w.quick}</option><option value="cost">{w.lowCost}</option><option value="recent">{w.recent}</option>
          </select></div>
        </div>
        <p className="sr-only" role="status" aria-atomic="true">{!result.loading && !result.error ? resultTitle + (pantry.length ? t(" for your {count} pantry ingredients.", {count: pantry.length}) : '.') : ''}</p>
        <p className="small muted">{pantry.length ? t("Based on your {count} selected ingredients", {count: pantry.length}) : w.browseAll}</p>
        {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : rows.length ?
          <div className="recipe-list">{rows.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />)}</div> :
          <Notice title={w.noResults} action={<Button onClick={() => {setParams({personalized: '0'}); if (!budget && !time && !category) clear();}}>{w.widen}</Button>}>{w.noResultsHelp}</Notice>}
        <RecipePagination data={result.data} onPage={page => {moveFocus.current = true; setParams(current => {const next = new URLSearchParams(current); next.set("page", String(page)); return next;});}} />
        {searchLog.error && <p className="small muted" role="status">{t('Search activity couldn’t be saved.')} <button className="text-button" onClick={searchLog.retry}>{t('Retry')}</button></p>}
        <div className="match-explainer"><h3 className="eyebrow">{w.meaning}</h3><p>{w.meaningHelp}</p></div>
      </section>
    </div>
  </div>;
}
