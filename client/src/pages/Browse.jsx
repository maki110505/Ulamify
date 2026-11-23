import {useEffect, useRef, useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {useResource} from '../hooks/useResource';
import {Button, ErrorState, Heading, Loading, Notice} from '../components/ui';
import {RecipePhoto} from '../components/RecipePhoto';
import {money} from '../lib/api';

export default function Browse() {
  const [params, setParams] = useSearchParams();
  const collection = params.get('collection') || 'all';
  const search = params.get('q') || '';
  const selectedId = params.get('recipe');
  const previewHeading = useRef(null);
  const selectedButton = useRef(null);
  const lastChoice = useRef(null);
  const searchInput = useRef(null);
  const [announcement, setAnnouncement] = useState('');
  const collections = useResource('/collections');
  const query = new URLSearchParams({sort: collection === 'favorites' ? 'rating' : 'recent'});
  if (collection !== 'all') query.set('collection', collection);
  const result = useResource(`/recipes?${query}`);
  const term = search.normalize('NFKC').trim().toLowerCase();
  const rows = (result.data || []).filter(recipe =>
    `${recipe.title} ${recipe.author.displayName}`.normalize('NFKC').toLowerCase().includes(term)
  );
  const selected = rows.find(recipe => recipe.id === selectedId);
  const activeCollection = collections.data?.find(item => item.id === collection);
  const heading = term ? `${rows.length} matching recipe${rows.length === 1 ? '' : 's'}` : `${rows.length} recipe${rows.length === 1 ? '' : 's'}`;

  function choose(id, button) {
    selectedButton.current = button;
    lastChoice.current = button;
    const updated = new URLSearchParams(params);
    updated.set('recipe', id);
    setParams(updated);
    if (id === selectedId) previewHeading.current?.focus();
  }
  function changeSearch(value) {
    setAnnouncement('');
    setParams({collection, ...(value ? {q: value} : {})}, {replace: true});
  }
  function backToResults() {
    const updated = new URLSearchParams(params);
    updated.delete('recipe');
    setParams(updated, {replace: true});
    selectedButton.current?.focus();
  }
  useEffect(() => {
    if (!selected) {
      if (document.activeElement === document.body && lastChoice.current?.isConnected) lastChoice.current.focus();
      return;
    }
    lastChoice.current = selectedButton.current;
    previewHeading.current?.focus({preventScroll: true});
    previewHeading.current?.scrollIntoView({block: 'nearest', behavior: 'instant'});
  }, [selected]);
  useEffect(() => {
    setAnnouncement('');
    if (result.loading || result.error) return;
    const timer = setTimeout(() => setAnnouncement(heading + (activeCollection ? ' in ' + activeCollection.label : '') + '.'), 350);
    return () => clearTimeout(timer);
  }, [heading, term, collection, activeCollection?.label, result.loading, result.error]);

  return <div className="section browse-page">
    <Heading eyebrow="The recipe journal" title={<>Everyday dishes.<br />Extraordinary home cooks.</>} description="Find your comfort food, a quick dinner, or something new to pass around." />
    <div className="collection-tabs" role="group" aria-label="Recipe collections">
      {(collections.data || [{id: 'all', label: 'All recipes'}]).map(item =>
        <Button key={item.id} variant={collection === item.id ? 'primary' : 'ghost'} aria-pressed={collection === item.id}
          onClick={() => setParams({collection: item.id, ...(search ? {q: search} : {})})}>{item.label}</Button>)}
    </div>
    {collections.error && <p role="status" className="small">Collections couldn’t load. <button type="button" className="text-button" onClick={collections.reload}>Retry collections</button></p>}
    {activeCollection && <p className="small muted">{activeCollection.description}</p>}
    <div role="search" className="browse-search">
      <label className="sr-only" htmlFor="browse-search">Search recipes or cooks</label>
      <input ref={searchInput} id="browse-search" type="search" value={search} maxLength={100} placeholder="Search recipes or home cooks…"
        aria-describedby="browse-search-help" onChange={e => changeSearch(e.target.value)} />
      {search && <Button variant="secondary" onClick={() => {changeSearch(''); searchInput.current?.focus();}}>Clear search</Button>}
    </div>
    <p id="browse-search-help" className="small muted">Choose a dish from the results to preview it.</p>
    <p role="status" aria-atomic="true" className="sr-only">{announcement}</p>
    {result.loading ? <Loading /> : result.error ? <>
      <ErrorState error={result.error} retry={result.reload} />
      <Button variant="secondary" onClick={() => setParams({})}>See all recipes</Button>
    </> : !rows.length ? <Notice title={term ? 'No matching recipes.' : 'Nothing in this collection yet.'}
      action={term ? undefined : <Button onClick={() => setParams({})}>See all recipes</Button>}>
      {term ? 'Try another dish name or cook, or clear your search in this collection.' : 'Explore another collection or share a recipe.'}
    </Notice> : <div className={'browse-editorial' + (!selected ? ' browse-editorial--list' : '')}>
      <section className="browse-index" aria-labelledby="browse-results-heading">
        <h2 id="browse-results-heading">{heading}</h2>
        <ul className="border-t border-line">{rows.map(recipe =>
          <li key={recipe.id} className="border-b border-line">
            <button type="button" className="browse-choice" aria-pressed={recipe.id === selectedId} aria-controls={recipe.id === selectedId ? 'browse-preview' : undefined}
              ref={recipe.id === selectedId ? selectedButton : null} onClick={e => choose(recipe.id, e.currentTarget)}>
              <span className="font-display text-2xl">{recipe.title}</span>
              <span className="small muted">by {recipe.author.displayName} · {recipe.time} min · {money(recipe.cost)}</span>
              {recipe.id === selectedId && <span className="small">Preview open</span>}
            </button>
          </li>)}</ul>
      </section>
      {selected && <article id="browse-preview" className="browse-feature" aria-labelledby="preview-title">
        <h2 id="preview-title" ref={previewHeading} tabIndex={-1}>{selected.title}</h2>
        <RecipePhoto key={selected.id + selected.image} image={selected.image} photo={selected.photo} description={selected.imageAlt} alt={selected.title} sizes="(max-width: 767px) 100vw, 50vw" width="620" height="390" />
        <Link to={`/cooks/${selected.author.id}`} className="small">by {selected.author.displayName}</Link>
        <p className="small muted">{selected.time} min · {money(selected.cost)} per recipe · {selected.servings} servings</p>
        <p className="small">{selected.ratingCount ? `${selected.rating.toFixed(1)} (${selected.ratingCount} reviews)` : 'New recipe'}</p>
        {selected.trusted && <span className="trusted-badge">Trusted recipe</span>}
        <p>{selected.description}</p>
        {selected.note && <blockquote className="browse-note"><p className="eyebrow">A note from {selected.author.displayName}</p><p>{selected.note}</p></blockquote>}
        <Button to={`/recipes/${selected.id}`}>Open recipe →</Button>
        <button type="button" className="text-button small" onClick={backToResults}>Back to results</button>
      </article>}
    </div>}
  </div>;
}
