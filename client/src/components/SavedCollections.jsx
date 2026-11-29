import {RecipePagination} from './RecipePagination';
import {translateUi} from '../lib/messages';
import {useEffect, useRef, useState} from 'react';
import {useText} from '../context/LanguageContext';
import {useSearchParams} from 'react-router-dom';
import {useAuth} from '../context/AppContext';
import {useResource} from '../hooks/useResource';
import {send} from '../lib/api';
import {RecipeRow} from './RecipeRow';
import {Button, ErrorState, Form, FormError, InputField, Loading, Modal, Notice} from './ui';

function CollectionNameDialog({collection, onClose, onSaved}) {
  const {language, t} = useText(); const fil = language === 'fil';
  const [name, setName] = useState(collection?.name || '');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(null);
    try {const row = await send('/my/collections' + (collection ? '/' + collection.id : ''), collection ? 'PATCH' : 'POST', {name}); onSaved(row);} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <Modal title={collection ? (translateUi("Rename collection", language)) : (translateUi("Create a collection", language))} onClose={onClose}>
    <Form error={error} onError={setError} className="collection-form" onSubmit={submit}>
      <InputField label={translateUi("Collection name", language)} name="name" value={name} onChange={event => setName(event.target.value)} required maxLength={60} autoFocus help={translateUi("For example, Try this week or Family favorites. Names must be unique in your account.", language)} />
      <FormError error={error} />
      <div className="row-actions"><Button type="submit" disabled={busy || !name.trim()}>{busy ? (translateUi("Saving…", language)) : collection ? (translateUi("Save name", language)) : (translateUi("Create collection", language))}</Button><Button variant="secondary" onClick={onClose}>{translateUi("Cancel", language)}</Button></div>
    </Form>
  </Modal>;
}
function MembershipForm({recipe, collections, onClose, onSaved}) {
  const {language, t} = useText(); const fil = language === 'fil';
  const [selected, setSelected] = useState(() => collections.filter(row => row.recipeIds.includes(recipe.id)).map(row => row.id));
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(null);
    try {await send('/my/recipes/' + encodeURIComponent(recipe.id) + '/collections', 'PUT', {collectionIds: selected}); onSaved();} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <Form error={error} onError={setError} className="collection-form" onSubmit={submit}>
    <fieldset><legend>{translateUi("Collections for", language)} {recipe.title}</legend>
      <p className="small muted">{translateUi("Choose any number. Clearing every choice keeps this recipe in All saved recipes.", language)}</p>
      <div className="collection-choices">{collections.map(row => <label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} />{row.name}</label>)}</div>
    </fieldset>
    <FormError error={error} />
    <div className="row-actions"><Button type="submit" disabled={busy}>{busy ? (translateUi("Saving…", language)) : (translateUi("Save collections", language))}</Button><Button variant="secondary" onClick={onClose}>{translateUi("Cancel", language)}</Button></div>
  </Form>;
}
function OrganizeDialog({recipe, onClose, onSaved}) {
  const {language, t} = useText(); const fil = language === 'fil';
  const result = useResource('/my/collections');
  return <Modal title={(translateUi("Organize ", language)) + recipe.title} onClose={onClose}>
    {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : !result.data.length ? <><p>{translateUi("Create a collection on your Saved page first. This recipe will stay in All saved recipes.", language)}</p><Button onClick={onClose}>{translateUi("Back to saved recipes", language)}</Button></> : <MembershipForm recipe={recipe} collections={result.data} onClose={onClose} onSaved={onSaved} />}
  </Modal>;
}
function DeleteCollectionDialog({collection, onClose, onDeleted}) {
  const {language, t} = useText(); const fil = language === 'fil';
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function remove() {
    if (busy) return; setBusy(true); setError(null);
    try {await send('/my/collections/' + collection.id, 'DELETE'); onDeleted();} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <Modal title={translateUi("Delete this collection?", language)} onClose={onClose}><p>{t("Delete “{name}”? Its recipes will stay in All saved recipes. The collection cannot be restored.", {name: collection.name})}</p><FormError error={error} /><div className="row-actions"><Button variant="secondary" onClick={onClose}>{translateUi("Keep collection", language)}</Button><Button className="danger-button" onClick={remove} disabled={busy}>{busy ? (translateUi("Deleting…", language)) : (translateUi("Delete collection", language))}</Button></div></Modal>;
}

export function SavedCollections() {
  const {language, t} = useText(); const fil = language === 'fil';
  const {favorites, favoritesLoading, favoritesError, refreshFavorites} = useAuth();
  const result = useResource('/my/collections');
  const [params, setParams] = useSearchParams(); const selectedId = params.get('collection');
  const recipes = useResource('/recipe-summaries?' + new URLSearchParams({scope: 'favorites', sort: 'recent', language, page: params.get('page') || '1', ...(selectedId ? {collectionId: selectedId} : {})}));
  const [dialog, setDialog] = useState(null); const [message, setMessage] = useState('');
  const live = useRef(true); const activeDialog = useRef(dialog); const activeSelection = useRef(selectedId);
  activeDialog.current = dialog; activeSelection.current = selectedId;
  useEffect(() => {live.current = true; return () => {live.current = false;};}, []);
  const heading = useRef(null); const focusResults = useRef(false);
  const favoriteKey = JSON.stringify(favorites.map(recipe => recipe.id).sort());
  const previousFavorites = useRef(favoriteKey);
  useEffect(() => {if (previousFavorites.current !== favoriteKey) {previousFavorites.current = favoriteKey; result.reload(); recipes.reload();}}, [favoriteKey, result.reload, recipes.reload]);
  useEffect(() => {
    const refresh = () => {result.reload(); recipes.reload(); refreshFavorites().catch(() => {});};
    window.addEventListener('focus', refresh); return () => window.removeEventListener('focus', refresh);
  }, [refreshFavorites, result.reload, recipes.reload]);
  const collections = result.data || [];
  const selected = collections.find(row => row.id === selectedId);
  const rows = recipes.data?.items || [];
  const total = recipes.data?.total || 0;
  useEffect(() => {if (focusResults.current && !result.loading && !favoritesLoading && !recipes.loading) {heading.current?.focus(); focusResults.current = false;}}, [selectedId, result.loading, favoritesLoading, recipes.loading]);
  function choose(id) {
    focusResults.current = true;
    setParams(previous => {const next = new URLSearchParams(previous); next.delete("page"); if (id) next.set('collection', id); else next.delete('collection'); return next;});
    if (!dialog && (id === selectedId || (!id && !selectedId))) {heading.current?.focus(); focusResults.current = false;}
  }
  function openDialog(value) {setMessage(''); setDialog(value);}
  function saved(row, request) {
    if (!live.current) return;
    setMessage("Collection saved."); result.reload();
    // A request finishing after Cancel must not close a newer dialog or switch accounts' URLs.
    if (activeDialog.current === request) {setDialog(null); choose(row.id);}
  }
  function deleted(id, request) {
    if (!live.current) return;
    setMessage("Collection deleted. Its recipes are still saved."); result.reload();
    if (activeDialog.current === request) setDialog(null);
    if (activeSelection.current === id) choose(null);
  }
  function organized(request) {
    if (!live.current) return;
    setMessage("Recipe collections updated."); result.reload(); recipes.reload();
    if (activeDialog.current === request) {focusResults.current = true; setDialog(null);}
  }
  const favoriteIds = new Set(favorites.map(recipe => recipe.id));
  const close = () => setDialog(null);
  return <>
    <p role="status" aria-atomic="true" className="small collection-status">{typeof message === "string" ? t(message) : t(message.key, message.values)}</p>
    <div className="pantry-workspace saved-workspace">
      <aside className="collection-rail saved-collection-rail" aria-labelledby="saved-collections-title">
        <h2 id="saved-collections-title">{translateUi("Your collections", language)}</h2><p className="small muted">{translateUi("Private to your account.", language)}</p>
        <nav className="saved-collection-nav" aria-label={translateUi("Saved recipe collections", language)}>
          <Button variant="ghost" aria-current={!selectedId ? 'page' : undefined} onClick={() => choose(null)}><span>{translateUi("All saved recipes", language)}</span><span>{favorites.length}</span></Button>
          {collections.map(row => <Button key={row.id} variant="ghost" aria-current={selectedId === row.id ? 'page' : undefined} onClick={() => choose(row.id)}><span>{row.name}</span><span>{row.recipeIds.filter(id => favoriteIds.has(id)).length}</span></Button>)}
        </nav>
        {result.loading && <p role="status" className="small muted">{translateUi("Loading collections…", language)}</p>}
        {result.error && !selectedId && <ErrorState error={result.error} retry={result.reload} />}
        {!result.loading && !result.error && !collections.length && <p className="small muted">{translateUi("Make a collection for the dishes you want to cook next.", language)}</p>}
        <Button variant="secondary" disabled={result.loading || !!result.error || collections.length >= 50} onClick={() => openDialog({kind: 'create'})}>{translateUi("+ New collection", language)}</Button>
        {collections.length >= 50 && <p className="small muted">{translateUi("You have reached the 50-collection limit.", language)}</p>}
        <p className="small muted">{translateUi("Removing a recipe from saved also removes it from every collection.", language)}</p><Button to="/find" variant="ghost">{translateUi("Find another recipe →", language)}</Button>
      </aside>
      <section className="saved-results" aria-labelledby="saved-results-title">
        <header className="saved-results-heading"><div><h2 id="saved-results-title" tabIndex={-1} ref={heading}>{selectedId ? selected?.name || (translateUi("Collection", language)) : (translateUi("All saved recipes", language))}</h2><p className="small muted">{t(total === 1 ? "{count} recipe" : "{count} recipes", {count: total})}</p></div>
          {selected && <div className="row-actions"><Button variant="secondary" onClick={() => openDialog({kind: 'rename', collection: selected})}>{translateUi("Rename collection", language)}</Button><Button variant="ghost" onClick={() => openDialog({kind: 'delete', collection: selected})}>{translateUi("Delete collection", language)}</Button></div>}
        </header>
        {favoritesLoading || recipes.loading ? <Loading /> : recipes.error && (!selectedId || selected) ? <ErrorState error={recipes.error} retry={recipes.reload} /> : favoritesError ? <ErrorState error={favoritesError} retry={() => refreshFavorites().catch(() => {})} /> : selectedId && result.loading ? <Loading /> : selectedId && result.error ? <ErrorState error={result.error} retry={result.reload} /> : selectedId && !selected ? <Notice title={translateUi("This collection is no longer available.", language)} action={<Button variant="secondary" onClick={() => choose(null)}>{translateUi("Show all saved recipes", language)}</Button>}>{translateUi("It may have been deleted in another tab.", language)}</Notice> : rows.length ? <div className="recipe-list">{rows.map(recipe => <RecipeRow recipe={recipe} mode="saved" key={recipe.id} onSavedChange={() => {setMessage({key: "{title} removed from saved recipes.", values: {title: recipe.title}}); heading.current?.focus();}} extraAction={<Button variant="ghost" className="text-button" aria-label={(translateUi("Organize ", language)) + recipe.title} onClick={() => openDialog({kind: 'organize', recipe})}>{translateUi("Organize", language)}</Button>} />)}</div> : selectedId ? <Notice title={translateUi("Nothing in this collection yet.", language)} action={<Button variant="secondary" onClick={() => choose(null)}>{translateUi("Choose from saved recipes", language)}</Button>}>{translateUi("Open All saved recipes and use Organize to add dishes here.", language)}</Notice> : <Notice title={translateUi("Your shelf is ready.", language)} action={<Button to="/browse">{translateUi("Find your first favorite →", language)}</Button>}>{translateUi("Save a recipe that you’d like to make again.", language)}</Notice>}
        <RecipePagination data={recipes.data} onPage={page => setParams(current => {const next = new URLSearchParams(current); next.set("page", String(page)); return next;})} />
      </section>
    </div>
    {dialog?.kind === 'create' && <CollectionNameDialog onClose={close} onSaved={row => saved(row, dialog)} />}
    {dialog?.kind === 'rename' && <CollectionNameDialog collection={dialog.collection} onClose={close} onSaved={row => saved(row, dialog)} />}
    {dialog?.kind === 'delete' && <DeleteCollectionDialog collection={dialog.collection} onClose={close} onDeleted={() => deleted(dialog.collection.id, dialog)} />}
    {dialog?.kind === 'organize' && <OrganizeDialog recipe={dialog.recipe} onClose={close} onSaved={() => organized(dialog)} />}
  </>;
}
