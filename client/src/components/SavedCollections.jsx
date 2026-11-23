import {useEffect, useRef, useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {useAuth} from '../context/AppContext';
import {useResource} from '../hooks/useResource';
import {send} from '../lib/api';
import {RecipeRow} from './RecipeRow';
import {Button, ErrorState, Form, FormError, InputField, Loading, Modal, Notice} from './ui';

function CollectionNameDialog({collection, onClose, onSaved}) {
  const [name, setName] = useState(collection?.name || '');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(null);
    try {const row = await send('/my/collections' + (collection ? '/' + collection.id : ''), collection ? 'PATCH' : 'POST', {name}); onSaved(row);} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <Modal title={collection ? 'Rename collection' : 'Create a collection'} onClose={onClose}>
    <Form error={error} onError={setError} className="collection-form" onSubmit={submit}>
      <InputField label="Collection name" name="name" value={name} onChange={event => setName(event.target.value)} required maxLength={60} autoFocus help="For example, Try this week or Family favorites. Names must be unique in your account." />
      <FormError error={error} />
      <div className="row-actions"><Button type="submit" disabled={busy || !name.trim()}>{busy ? 'Saving…' : collection ? 'Save name' : 'Create collection'}</Button><Button variant="secondary" onClick={onClose}>Cancel</Button></div>
    </Form>
  </Modal>;
}
function MembershipForm({recipe, collections, onClose, onSaved}) {
  const [selected, setSelected] = useState(() => collections.filter(row => row.recipeIds.includes(recipe.id)).map(row => row.id));
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(null);
    try {await send('/my/recipes/' + encodeURIComponent(recipe.id) + '/collections', 'PUT', {collectionIds: selected}); onSaved();} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <Form error={error} onError={setError} className="collection-form" onSubmit={submit}>
    <fieldset><legend>Collections for {recipe.title}</legend>
      <p className="small muted">Choose any number. Clearing every choice keeps this recipe in All saved recipes.</p>
      <div className="collection-choices">{collections.map(row => <label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} />{row.name}</label>)}</div>
    </fieldset>
    <FormError error={error} />
    <div className="row-actions"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save collections'}</Button><Button variant="secondary" onClick={onClose}>Cancel</Button></div>
  </Form>;
}
function OrganizeDialog({recipe, onClose, onSaved}) {
  const result = useResource('/my/collections');
  return <Modal title={'Organize ' + recipe.title} onClose={onClose}>
    {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : !result.data.length ? <><p>Create a collection on your Saved page first. This recipe will stay in All saved recipes.</p><Button onClick={onClose}>Back to saved recipes</Button></> : <MembershipForm recipe={recipe} collections={result.data} onClose={onClose} onSaved={onSaved} />}
  </Modal>;
}
function DeleteCollectionDialog({collection, onClose, onDeleted}) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function remove() {
    if (busy) return; setBusy(true); setError(null);
    try {await send('/my/collections/' + collection.id, 'DELETE'); onDeleted();} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <Modal title="Delete this collection?" onClose={onClose}><p>Delete “{collection.name}”? Its recipes will stay in All saved recipes. The collection cannot be restored.</p><FormError error={error} /><div className="row-actions"><Button variant="secondary" onClick={onClose}>Keep collection</Button><Button className="danger-button" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete collection'}</Button></div></Modal>;
}

export function SavedCollections() {
  const {favorites, favoritesLoading, favoritesError, refreshFavorites} = useAuth();
  const result = useResource('/my/collections');
  const [params, setParams] = useSearchParams(); const selectedId = params.get('collection');
  const [dialog, setDialog] = useState(null); const [message, setMessage] = useState('');
  const live = useRef(true); const activeDialog = useRef(dialog); const activeSelection = useRef(selectedId);
  activeDialog.current = dialog; activeSelection.current = selectedId;
  useEffect(() => {live.current = true; return () => {live.current = false;};}, []);
  const heading = useRef(null); const focusResults = useRef(false);
  const favoriteKey = JSON.stringify(favorites.map(recipe => recipe.id).sort());
  const previousFavorites = useRef(favoriteKey);
  useEffect(() => {if (previousFavorites.current !== favoriteKey) {previousFavorites.current = favoriteKey; result.reload();}}, [favoriteKey, result.reload]);
  useEffect(() => {
    const refresh = () => {result.reload(); refreshFavorites().catch(() => {});};
    window.addEventListener('focus', refresh); return () => window.removeEventListener('focus', refresh);
  }, [refreshFavorites, result.reload]);
  const collections = result.data || [];
  const selected = collections.find(row => row.id === selectedId);
  const rows = selectedId ? favorites.filter(recipe => selected?.recipeIds.includes(recipe.id)) : favorites;
  useEffect(() => {if (focusResults.current && !result.loading && !favoritesLoading) {heading.current?.focus(); focusResults.current = false;}}, [selectedId, result.loading, favoritesLoading]);
  function choose(id) {
    focusResults.current = true;
    setParams(previous => {const next = new URLSearchParams(previous); if (id) next.set('collection', id); else next.delete('collection'); return next;});
    if (!dialog && (id === selectedId || (!id && !selectedId))) {heading.current?.focus(); focusResults.current = false;}
  }
  function openDialog(value) {setMessage(''); setDialog(value);}
  function saved(row, request) {
    if (!live.current) return;
    setMessage('Collection saved.'); result.reload();
    // A request finishing after Cancel must not close a newer dialog or switch accounts' URLs.
    if (activeDialog.current === request) {setDialog(null); choose(row.id);}
  }
  function deleted(id, request) {
    if (!live.current) return;
    setMessage('Collection deleted. Its recipes are still saved.'); result.reload();
    if (activeDialog.current === request) setDialog(null);
    if (activeSelection.current === id) choose(null);
  }
  function organized(request) {
    if (!live.current) return;
    setMessage('Recipe collections updated.'); result.reload();
    if (activeDialog.current === request) {focusResults.current = true; setDialog(null);}
  }
  const favoriteIds = new Set(favorites.map(recipe => recipe.id));
  const close = () => setDialog(null);
  return <>
    <p role="status" aria-atomic="true" className="small collection-status">{message}</p>
    <div className="pantry-workspace saved-workspace">
      <aside className="collection-rail saved-collection-rail" aria-labelledby="saved-collections-title">
        <h2 id="saved-collections-title">Your collections</h2><p className="small muted">Private to your account.</p>
        <nav className="saved-collection-nav" aria-label="Saved recipe collections">
          <Button variant="ghost" aria-current={!selectedId ? 'page' : undefined} onClick={() => choose(null)}><span>All saved recipes</span><span>{favorites.length}</span></Button>
          {collections.map(row => <Button key={row.id} variant="ghost" aria-current={selectedId === row.id ? 'page' : undefined} onClick={() => choose(row.id)}><span>{row.name}</span><span>{row.recipeIds.filter(id => favoriteIds.has(id)).length}</span></Button>)}
        </nav>
        {result.loading && <p role="status" className="small muted">Loading collections…</p>}
        {result.error && !selectedId && <ErrorState error={result.error} retry={result.reload} />}
        {!result.loading && !result.error && !collections.length && <p className="small muted">Make a collection for the dishes you want to cook next.</p>}
        <Button variant="secondary" disabled={result.loading || !!result.error || collections.length >= 50} onClick={() => openDialog({kind: 'create'})}>+ New collection</Button>
        {collections.length >= 50 && <p className="small muted">You have reached the 50-collection limit.</p>}
        <p className="small muted">Removing a recipe from saved also removes it from every collection.</p><Button to="/find" variant="ghost">Find another recipe →</Button>
      </aside>
      <section className="saved-results" aria-labelledby="saved-results-title">
        <header className="saved-results-heading"><div><h2 id="saved-results-title" tabIndex={-1} ref={heading}>{selectedId ? selected?.name || 'Collection' : 'All saved recipes'}</h2><p className="small muted">{rows.length} {rows.length === 1 ? 'recipe' : 'recipes'}</p></div>
          {selected && <div className="row-actions"><Button variant="secondary" onClick={() => openDialog({kind: 'rename', collection: selected})}>Rename collection</Button><Button variant="ghost" onClick={() => openDialog({kind: 'delete', collection: selected})}>Delete collection</Button></div>}
        </header>
        {favoritesLoading ? <Loading /> : favoritesError ? <ErrorState error={favoritesError} retry={() => refreshFavorites().catch(() => {})} /> : selectedId && result.loading ? <Loading /> : selectedId && result.error ? <ErrorState error={result.error} retry={result.reload} /> : selectedId && !selected ? <Notice title="This collection is no longer available." action={<Button variant="secondary" onClick={() => choose(null)}>Show all saved recipes</Button>}>It may have been deleted in another tab.</Notice> : rows.length ? <div className="recipe-list">{rows.map(recipe => <RecipeRow recipe={recipe} mode="saved" key={recipe.id} onSavedChange={() => {setMessage(recipe.title + " removed from saved recipes."); heading.current?.focus();}} extraAction={<Button variant="ghost" className="text-button" aria-label={'Organize ' + recipe.title} onClick={() => openDialog({kind: 'organize', recipe})}>Organize</Button>} />)}</div> : selectedId ? <Notice title="Nothing in this collection yet." action={<Button variant="secondary" onClick={() => choose(null)}>Choose from saved recipes</Button>}>Open All saved recipes and use Organize to add dishes here.</Notice> : <Notice title="Your shelf is ready." action={<Button to="/browse">Find your first favorite →</Button>}>Save a recipe that you’d like to make again.</Notice>}
      </section>
    </div>
    {dialog?.kind === 'create' && <CollectionNameDialog onClose={close} onSaved={row => saved(row, dialog)} />}
    {dialog?.kind === 'rename' && <CollectionNameDialog collection={dialog.collection} onClose={close} onSaved={row => saved(row, dialog)} />}
    {dialog?.kind === 'delete' && <DeleteCollectionDialog collection={dialog.collection} onClose={close} onDeleted={() => deleted(dialog.collection.id, dialog)} />}
    {dialog?.kind === 'organize' && <OrganizeDialog recipe={dialog.recipe} onClose={close} onSaved={() => organized(dialog)} />}
  </>;
}
