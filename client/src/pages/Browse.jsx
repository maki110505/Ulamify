import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useResource } from '../hooks/useResource';
import { Button, ErrorState, Heading, Loading, Notice } from '../components/ui';
import { imageUrl, money } from '../lib/api';

const collections = [
  ['all', 'All recipes'], ['budget', 'Under ₱150'],
  ['quick', '30 minutes or less'], ['favorites', 'Community favorites'],
];

export default function Browse() {
  const [params, setParams] = useSearchParams();
  const collection = params.get('collection') || 'all';
  const search = params.get('q') || '';
  const selectedId = params.get('recipe');
  const previewHeading = useRef(null);
  const selectedButton = useRef(null);
  const query = new URLSearchParams({sort: collection === 'favorites' ? 'rating' : 'recent'});
  if (collection === 'budget') query.set('maxCost', '150');
  if (collection === 'quick') query.set('maxTime', '30');
  const result = useResource(`/recipes?${query}`);
  const term = search.trim().toLowerCase();
  const rows = (result.data || []).filter(recipe =>
    (collection !== 'favorites' || recipe.ratingCount >= 5) &&
    `${recipe.title} ${recipe.author.displayName}`.toLowerCase().includes(term)
  );
  const selected = rows.find(recipe => recipe.id === selectedId);

  function choose(id) {
    const updated = new URLSearchParams(params);
    updated.set('recipe', id);
    setParams(updated, {replace: true});
    if (id === selectedId) previewHeading.current?.focus();
  }

  useEffect(() => {
    if (selected) previewHeading.current?.focus();
  }, [selected]);

  return (
    <div className="section browse-page">
      <Heading eyebrow="The recipe journal" title={<>Everyday dishes.<br />Extraordinary home cooks.</>} description="Find your comfort food, a quick dinner, or something new to pass around." />
      <div className="collection-tabs" aria-label="Recipe collections">
        {collections.map(([value, label]) => (
          <Button key={value} variant={collection === value ? 'primary' : 'ghost'}
            aria-pressed={collection === value} onClick={() => setParams({collection: value, ...(search ? {q: search} : {})})}>
            {label}
          </Button>
        ))}
      </div>
      <div role="search" className="browse-search">
        <label className="sr-only" htmlFor="browse-search">Search recipes or cooks</label>
        <input id="browse-search" type="search" value={search} maxLength={100} placeholder="Search recipes or home cooks…"
          onChange={event => setParams({collection, ...(event.target.value ? {q: event.target.value} : {})}, {replace: true})} />
      </div>
      {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : !rows.length ? (
        <Notice title={term ? 'No matching recipes.' : 'Nothing in this collection yet.'} action={<Button onClick={() => setParams({})}>See all recipes</Button>}>
          Try another collection, dish name, or cook.
        </Notice>
      ) : (
        <div className="browse-editorial">
          <section className="browse-index" aria-labelledby="browse-results-heading">
            <h2 id="browse-results-heading" aria-live="polite">{term ? `${rows.length} matching recipe${rows.length === 1 ? '' : 's'}` : 'Fresh from the community'}</h2>
            <ul className="border-t border-line">
              {rows.map(recipe => (
                <li key={recipe.id} className="border-b border-line">
                  <button type="button" className="browse-choice" aria-pressed={recipe.id === selectedId}
                    ref={recipe.id === selectedId ? selectedButton : null} onClick={() => choose(recipe.id)}>
                    <span className="font-display text-2xl">{recipe.title}</span>
                    <span className="small muted">by {recipe.author.displayName} · {recipe.time} min</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          {selected && (
            <article className="browse-feature" aria-labelledby="preview-title">
              <h2 id="preview-title" ref={previewHeading} tabIndex={-1}>{selected.title}</h2>
              {selected.image && <img src={imageUrl(selected.image)} alt={selected.title} width="620" height="390" />}
              <Link to={`/cooks/${selected.author.id}`} className="small">by {selected.author.displayName}</Link>
              <p className="small muted">{selected.time} min · {money(selected.cost)} / recipe · {selected.servings} servings</p>
              <p className="small">{selected.ratingCount ? `${selected.rating.toFixed(1)} (${selected.ratingCount} reviews)` : 'New recipe'}</p>
              <p>{selected.description}</p>
              <Button to={`/recipes/${selected.id}`}>Open recipe →</Button>
              <button type="button" className="text-button small" onClick={() => selectedButton.current?.focus()}>Back to results</button>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
