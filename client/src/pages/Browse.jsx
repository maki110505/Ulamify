import {useDebouncedValue} from '../hooks/useDebouncedValue';
import {RecipePagination} from '../components/RecipePagination';
import {translateUi} from '../lib/messages';
import {useEffect, useMemo, useRef, useState} from 'react';
import {useLanguage} from '../context/LanguageContext';
import {collectionLabel} from '../lib/collectionLanguage';
import {translatedRecipe} from '../lib/recipeTranslation';
import {Link, useSearchParams} from 'react-router-dom';
import {useResource} from '../hooks/useResource';
import {Button, ErrorState, Heading, Loading, Notice} from '../components/ui';
import {RecipePhoto} from '../components/RecipePhoto';
import {ScheduleMealButton} from '../context/MealPlannerContext';
import {money} from '../lib/api';

export default function Browse() {
  const {language} = useLanguage(); const fil = language === 'fil';
  const [params, setParams] = useSearchParams();
  const collection = params.get('collection') || 'all';
  const search = params.get('q') || '';
  const selectedId = params.get('recipe');
  const previewHeading = useRef(null);
  const indexHeading = useRef(null); const resultFocus = useRef(false);
  const selectedButton = useRef(null);
  const lastChoice = useRef(null);
  const searchInput = useRef(null);
  const [announcement, setAnnouncement] = useState('');
  const collections = useResource('/collections');
  const term = search.normalize('NFKC').trim();
  const settledTerm = useDebouncedValue(term);
  const query = new URLSearchParams({sort: collection === 'favorites' ? 'rating' : 'recent', page: params.get('page') || '1', language, ...(settledTerm ? {q: settledTerm} : {})});
  if (collection !== 'all') query.set('collection', collection);
  const resource = useResource(`/recipe-summaries?${query}`);
  const result = {...resource, loading: resource.loading || term !== settledTerm};

  const localized = useMemo(() => (result.data?.items || []).map(original => ({original, view: translatedRecipe(original, language)})), [result.data, language]);
  const rows = localized.map(({original, view}) => ({...view.recipe, contentLanguage: view.translated ? language : original.originalLanguage || ''}));
  const selectedSummary = rows.find(recipe => recipe.id === selectedId);
  const detail = useResource(selectedSummary ? '/recipes/' + encodeURIComponent(selectedSummary.id) : null);
  const selectedView = detail.data ? translatedRecipe(detail.data, language) : null;
  const selected = selectedView ? {...selectedView.recipe, contentLanguage: selectedView.translated ? language : detail.data.originalLanguage || ''} : null;
  const total = result.data?.total || 0;
  const collectionRows = (collections.data || [{id: 'all', label: 'All recipes'}]).map(item => collectionLabel(item, language));
  const activeCollection = collectionRows.find(item => item.id === collection);
  const heading = translateUi(term ? (total === 1 ? "{count} matching recipe" : "{count} matching recipes") : (rows.length === 1 ? "{count} recipe" : "{count} recipes"), language, {count: total});

  useEffect(() => {if (!result.loading && resultFocus.current) {indexHeading.current?.focus(); resultFocus.current = false;}}, [result.loading]);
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
  }, [selected?.id, detail.loading]);
  useEffect(() => {
    setAnnouncement('');
    if (result.loading || result.error) return;
    const timer = setTimeout(() => setAnnouncement(heading + (activeCollection ? (translateUi(" in ", language)) + activeCollection.label : '') + '.'), 350);
    return () => clearTimeout(timer);
  }, [heading, term, collection, activeCollection?.label, result.loading, result.error]);

  return <div className="section browse-page">
    <Heading eyebrow={translateUi("The recipe journal", language)} title={translateUi("Everyday dishes. Extraordinary home cooks.", language)} description={translateUi("Find your comfort food, a quick dinner, or something new to pass around.", language)} />
    <div className="collection-tabs" role="group" aria-label={translateUi("Recipe collections", language)}>
      {collectionRows.map(item =>
        <Button key={item.id} variant={collection === item.id ? 'primary' : 'ghost'} aria-pressed={collection === item.id}
          onClick={() => setParams({collection: item.id, ...(search ? {q: search} : {})})}>{item.label}</Button>)}
    </div>
    {collections.error && <p role="status" className="small">{translateUi("Collections couldn’t load. ", language)}<button type="button" className="text-button" onClick={collections.reload}>{translateUi("Retry collections", language)}</button></p>}
    {activeCollection && <p className="small muted">{activeCollection.description}</p>}
    <div role="search" className="browse-search">
      <label className="sr-only" htmlFor="browse-search">{translateUi("Search recipes or cooks", language)}</label>
      <input ref={searchInput} id="browse-search" type="search" value={search} maxLength={100} placeholder={translateUi("Search recipes or home cooks…", language)}
        aria-describedby="browse-search-help" onChange={e => changeSearch(e.target.value)} />
      {search && <Button variant="secondary" onClick={() => {changeSearch(''); searchInput.current?.focus();}}>{translateUi("Clear search", language)}</Button>}
    </div>
    <p id="browse-search-help" className="small muted">{translateUi("Choose a dish from the results to preview it.", language)}</p>
    <p role="status" aria-atomic="true" className="sr-only">{announcement}</p>
    {result.loading ? <Loading /> : result.error ? <>
      <ErrorState error={result.error} retry={result.reload} />
      <Button variant="secondary" onClick={() => setParams({})}>{translateUi("See all recipes", language)}</Button>
    </> : !rows.length ? <Notice title={term ? (translateUi("No matching recipes.", language)) : (translateUi("Nothing in this collection yet.", language))}
      action={term ? undefined : <Button onClick={() => setParams({})}>{translateUi("See all recipes", language)}</Button>}>
      {term ? (translateUi("Try another dish name or cook, or clear your search in this collection.", language)) : (translateUi("Explore another collection or share a recipe.", language))}
    </Notice> : <div className={'browse-editorial' + (!selected ? ' browse-editorial--list' : '')}>
      <section className="browse-index" aria-labelledby="browse-results-heading">
        <h2 id="browse-results-heading" tabIndex={-1} ref={indexHeading}>{heading}</h2>
        <ul className="border-t border-line">{rows.map(recipe =>
          <li key={recipe.id} className="border-b border-line">
            <button type="button" className="browse-choice" aria-pressed={recipe.id === selectedId} aria-controls={recipe.id === selectedId ? 'browse-preview' : undefined}
              ref={recipe.id === selectedId ? selectedButton : null} onClick={e => choose(recipe.id, e.currentTarget)}>
              <span className="font-display text-2xl" lang={recipe.contentLanguage}>{recipe.title}</span>
              <span className="small muted">{translateUi("by", language)} {recipe.author.displayName} · {recipe.time} min · {money(recipe.cost, language)}</span>
              {recipe.id === selectedId && <span className="small">{translateUi("Preview open", language)}</span>}
            </button>
          </li>)}</ul>
        <RecipePagination data={result.data} onPage={page => {resultFocus.current = true; const next = new URLSearchParams(params); next.set("page", String(page)); next.delete("recipe"); setParams(next);}} />
      </section>
      {selectedSummary && detail.loading && <Loading />}
      {selectedSummary && detail.error && <ErrorState error={detail.error} retry={detail.reload} />}
      {selected && <article id="browse-preview" className="browse-feature" aria-labelledby="preview-title">
        <h2 id="preview-title" lang={selected.contentLanguage} ref={previewHeading} tabIndex={-1}>{selected.title}</h2>
        <RecipePhoto lang={selected.imageAlt ? selected.originalLanguage || "" : selected.contentLanguage} key={selected.id + selected.image} image={selected.image} photo={selected.photo} description={selected.imageAlt} alt={selected.title} sizes="(max-width: 767px) 100vw, 50vw" width="620" height="390" />
        <Link to={`/cooks/${selected.author.id}`} className="small">{translateUi("by", language)} {selected.author.displayName}</Link>
        <p className="small muted">{selected.time} min · {money(selected.cost, language)} {translateUi("per recipe", language)} · {selected.servings} {translateUi("servings", language)}</p>
        <p className="small">{selected.ratingCount ? `${selected.rating.toFixed(1)} (${selected.ratingCount} ${translateUi("reviews", language)})` : (translateUi("New recipe", language))}</p>
        {selected.trusted && <span className="trusted-badge">{translateUi("Trusted recipe", language)}</span>}
        <p lang={selected.contentLanguage}>{selected.description}</p>
        {selected.note && <blockquote className="browse-note"><p className="eyebrow">{translateUi("A note from", language)} {selected.author.displayName}</p><p lang={selected.contentLanguage}>{selected.note}</p></blockquote>}
        <Button to={`/recipes/${selected.id}`}>{translateUi("Open recipe →", language)}</Button>
        <ScheduleMealButton recipe={selected} />
        <button type="button" className="text-button small" onClick={backToResults}>{translateUi("Back to results", language)}</button>
      </article>}
    </div>}
  </div>;
}
