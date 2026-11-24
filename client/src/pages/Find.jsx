import { useRef, useState } from 'react';
import {useLanguage} from '../context/LanguageContext';
import {interfaceWords} from '../lib/interfaceWords';
import {ingredientLabel} from '../lib/ingredientLabels';
import { useSearchParams } from 'react-router-dom';
import { usePantry, examplePantry } from '../context/AppContext';
import { PantryInput } from '../components/PantryInput';
import { RecipeRow } from '../components/RecipeRow';
import { Button, Heading, Loading, ErrorState, Notice } from '../components/ui';
import { useResource } from '../hooks/useResource';
import { useSearchLog } from '../hooks/useSearchLog';

export default function Find() {
  const {language} = useLanguage(); const w = interfaceWords[language];
  const {pantry, setPantry, removeIngredient, aliasesReady} = usePantry();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const input = useRef(null);
  const budget = params.get('maxCost') || '';
  const time = params.get('maxTime') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'match';
  const categories = useResource('/categories');
  const query = new URLSearchParams({sort});
  if (pantry.length) query.set('ingredients', pantry.join(','));
  if (budget) query.set('maxCost', budget);
  if (time) query.set('maxTime', time);
  if (category) query.set('category', category);
  const result = useResource(`/recipes?${query}`);
  const searchLog = useSearchLog(pantry, aliasesReady && !result.loading && !result.error);
  const count = result.data?.length || 0;
  const resultTitle = language === 'fil' ? (result.loading ? 'Hinahanap ang susunod mong ulam…' : result.error ? 'Mga tugmang recipe' : `${count} recipe na maaaring subukan`) : (result.loading ? 'Finding your next ulam…' : result.error ? 'Recipe matches' : `${count} recipe${count === 1 ? '' : 's'} to try`);
  function filter(key, value) {
    setParams(current => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, {replace: true});
  }
  function remove(name) {
    removeIngredient(name);
    setAnnouncement(name + ' ' + w.removed);
    input.current?.focus();
  }
  function clear() {
    setPantry([]);
    setAnnouncement(w.cleared);
    input.current?.focus();
  }
  return <div className="section finder-page">
    <Heading eyebrow={w.finderEyebrow} title={w.finderTitle} description={w.finderHelp} />
    <div className="pantry-workspace">
      <aside className="pantry-panel">
        <h2 className="eyebrow">{w.pantry} · {pantry.length}</h2>
        <PantryInput inputRef={input} onAdded={setAnnouncement} />
        <p className="small pantry-feedback" role="status" aria-atomic="true">{announcement}</p>
        <hr />
        <div className="pantry-chips">{pantry.map(name => <button key={name} className="ingredient-chip" onClick={() => remove(name)} aria-label={`${w.remove} ${ingredientLabel(name, language)}`}>
          <span>{ingredientLabel(name, language)}</span><span aria-hidden="true">×</span>
        </button>)}</div>
        {pantry.length ? <Button variant="ghost" className="text-button" onClick={clear}>{w.clear}</Button> : <>
          <p className="muted small">{w.pantryEmpty}</p>
          <Button variant="secondary" onClick={() => {setPantry(examplePantry); setAnnouncement(w.exampleAdded); input.current?.focus();}}>{w.example}</Button>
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
            <option value="">{w.categories}</option>{[...new Set([...(categories.data || []), category].filter(Boolean))].map(value => <option key={value}>{value}</option>)}
          </select>{categories.error && <button className="text-button small" onClick={categories.reload}>{w.retryCategories}</button>}</div>
          {(budget || time || category) && <Button variant="ghost" className="text-button" onClick={() => setParams({...(sort !== 'match' ? {sort} : {})}, {replace: true})}>{w.reset}</Button>}
        </div>
        <p className="muted small">{w.quantities}</p>
      </aside>
      <section className="recipe-results" aria-labelledby="result-title">
        <div className="results-heading"><h2 id="result-title">{resultTitle}</h2>
          <div className="sort-field"><label htmlFor="sort">{w.sort}</label><select id="sort" value={sort} onChange={e => filter('sort', e.target.value)}>
            <option value="match">{w.match}</option><option value="rating">{w.rated}</option><option value="time">{w.quick}</option><option value="cost">{w.lowCost}</option><option value="recent">{w.recent}</option>
          </select></div>
        </div>
        <p className="sr-only" role="status" aria-atomic="true">{!result.loading && !result.error ? resultTitle + (pantry.length ? ` for your ${pantry.length} pantry ingredients.` : '.') : ''}</p>
        <p className="small muted">{pantry.length ? `Based on your ${pantry.length} selected ingredients` : w.browseAll}</p>
        {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : result.data.length ?
          <div className="recipe-list">{result.data.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />)}</div> :
          <Notice title={w.noResults} action={<Button onClick={() => {setParams({}); if (!budget && !time && !category) clear();}}>{w.widen}</Button>}>{w.noResultsHelp}</Notice>}
        {searchLog.error && <p className="small muted" role="status">Search activity couldn’t be saved. <button className="text-button" onClick={searchLog.retry}>Retry</button></p>}
        <div className="match-explainer"><h3 className="eyebrow">{w.meaning}</h3><p>{w.meaningHelp}</p></div>
      </section>
    </div>
  </div>;
}
