import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePantry, examplePantry } from '../context/AppContext';
import { PantryInput } from '../components/PantryInput';
import { RecipeRow } from '../components/RecipeRow';
import { Button, Heading, Loading, ErrorState, Notice } from '../components/ui';
import { useResource } from '../hooks/useResource';
import { useSearchLog } from '../hooks/useSearchLog';

export default function Find() {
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
  const resultTitle = result.loading ? 'Finding your next ulam…' : result.error ? 'Recipe matches' : `${count} recipe${count === 1 ? '' : 's'} to try`;
  function filter(key, value) {
    setParams(current => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }, {replace: true});
  }
  function remove(name) {
    removeIngredient(name);
    setAnnouncement(name + ' removed from your pantry.');
    input.current?.focus();
  }
  function clear() {
    setPantry([]);
    setAnnouncement('Your pantry is cleared.');
    input.current?.focus();
  }
  return <div className="section finder-page">
    <Heading eyebrow="Your next ulam" title={<>A little pantry.<br />A lot of possibilities.</>} description="Choose what you have. Compare ingredient matches, then make it your own." />
    <div className="pantry-workspace">
      <aside className="pantry-panel">
        <h2 className="eyebrow">Your pantry · {pantry.length}</h2>
        <PantryInput inputRef={input} onAdded={setAnnouncement} />
        <p className="small pantry-feedback" role="status" aria-atomic="true">{announcement}</p>
        <hr />
        <div className="pantry-chips">{pantry.map(name => <button key={name} className="ingredient-chip" onClick={() => remove(name)} aria-label={`Remove ${name}`}>
          <span>{name}</span><span aria-hidden="true">×</span>
        </button>)}</div>
        {pantry.length ? <Button variant="ghost" className="text-button" onClick={clear}>Clear ingredients</Button> : <>
          <p className="muted small">Add an ingredient to see what you can cook.</p>
          <Button variant="secondary" onClick={() => {setPantry(examplePantry); setAnnouncement('Example pantry added with six ingredients.'); input.current?.focus();}}>Try an example pantry</Button>
        </>}
        <hr />
        <Button className="filter-toggle" variant="secondary" onClick={() => setFiltersOpen(v => !v)} aria-expanded={filtersOpen} aria-controls="pantry-filters">Filter recipes</Button>
        <div id="pantry-filters" className={`pantry-filters ${filtersOpen ? 'is-open' : ''}`}>
          <h3 className="eyebrow">Narrow it down</h3>
          <p className="small muted">Matches update as you change a filter.</p>
          <div className="field"><label htmlFor="budget">Budget per recipe</label><select id="budget" value={budget} onChange={e => filter('maxCost', e.target.value)}>
            <option value="">Any budget</option>{[100,150,200,300].map(value => <option value={value} key={value}>₱{value} or less</option>)}
          </select></div>
          <div className="field"><label htmlFor="time">Maximum cooking time</label><select id="time" value={time} onChange={e => filter('maxTime', e.target.value)}>
            <option value="">Any duration</option>{[20,30,45,60].map(value => <option value={value} key={value}>{value} minutes</option>)}
          </select></div>
          <div className="field"><label htmlFor="category">Category</label><select id="category" value={category} onChange={e => filter('category', e.target.value)}>
            <option value="">All categories</option>{[...new Set([...(categories.data || []), category].filter(Boolean))].map(value => <option key={value}>{value}</option>)}
          </select>{categories.error && <button className="text-button small" onClick={categories.reload}>Retry loading categories</button>}</div>
          {(budget || time || category) && <Button variant="ghost" className="text-button" onClick={() => setParams({...(sort !== 'match' ? {sort} : {})}, {replace: true})}>Reset filters</Button>}
        </div>
        <p className="muted small">Matches compare ingredient names. Check quantities before cooking.</p>
      </aside>
      <section className="recipe-results" aria-labelledby="result-title">
        <div className="results-heading"><h2 id="result-title">{resultTitle}</h2>
          <div className="sort-field"><label htmlFor="sort">Sort:</label><select id="sort" value={sort} onChange={e => filter('sort', e.target.value)}>
            <option value="match">Best match</option><option value="rating">Top rated</option><option value="time">Quickest first</option><option value="cost">Lowest cost</option><option value="recent">Recently added</option>
          </select></div>
        </div>
        <p className="sr-only" role="status" aria-atomic="true">{!result.loading && !result.error ? resultTitle + (pantry.length ? ` for your ${pantry.length} pantry ingredients.` : '.') : ''}</p>
        <p className="small muted">{pantry.length ? `Based on your ${pantry.length} selected ingredients` : 'Browse all recipes, or add ingredients to find your matches.'}</p>
        {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : result.data.length ?
          <div className="recipe-list">{result.data.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />)}</div> :
          <Notice title="No recipes for this pantry yet." action={<Button onClick={() => {setParams({}); if (!budget && !time && !category) clear();}}>Widen the search →</Button>}>Try another category, a wider budget, more cooking time, or a different mix of ingredients.</Notice>}
        {searchLog.error && <p className="small muted" role="status">Search activity couldn’t be saved. <button className="text-button" onClick={searchLog.retry}>Retry</button></p>}
        <div className="match-explainer"><h3 className="eyebrow">What does 100% mean?</h3><p>You selected all ingredient names listed for the recipe. Check quantities and cooking instructions before starting.</p></div>
      </section>
    </div>
  </div>;
}
