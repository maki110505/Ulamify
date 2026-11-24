import {useEffect, useRef, useState} from 'react';
import {useLanguage} from '../context/LanguageContext';
import {useSearchParams} from 'react-router-dom';
import {useAuth} from '../context/AppContext';
import {useResource} from '../hooks/useResource';
import {send} from '../lib/api';
import {RecipeRow} from './RecipeRow';
import {Button, ErrorState, Form, FormError, InputField, Loading, Modal, Notice} from './ui';

function CollectionNameDialog({collection, onClose, onSaved}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const [name, setName] = useState(collection?.name || '');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(null);
    try {const row = await send('/my/collections' + (collection ? '/' + collection.id : ''), collection ? 'PATCH' : 'POST', {name}); onSaved(row);} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <Modal title={collection ? (fil ? 'Palitan ang pangalan ng koleksiyon' : 'Rename collection') : (fil ? 'Gumawa ng koleksiyon' : 'Create a collection')} onClose={onClose}>
    <Form error={error} onError={setError} className="collection-form" onSubmit={submit}>
      <InputField label={fil ? "Pangalan ng koleksiyon" : "Collection name"} name="name" value={name} onChange={event => setName(event.target.value)} required maxLength={60} autoFocus help={fil ? "Halimbawa, Lutuin ngayong linggo o Paborito ng pamilya. Dapat natatangi ang bawat pangalan sa account mo." : "For example, Try this week or Family favorites. Names must be unique in your account."} />
      <FormError error={error} />
      <div className="row-actions"><Button type="submit" disabled={busy || !name.trim()}>{busy ? (fil ? 'Sine-save…' : 'Saving…') : collection ? (fil ? 'I-save ang pangalan' : 'Save name') : (fil ? 'Gumawa ng koleksiyon' : 'Create collection')}</Button><Button variant="secondary" onClick={onClose}>{fil ? 'Kanselahin' : 'Cancel'}</Button></div>
    </Form>
  </Modal>;
}
function MembershipForm({recipe, collections, onClose, onSaved}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const [selected, setSelected] = useState(() => collections.filter(row => row.recipeIds.includes(recipe.id)).map(row => row.id));
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(null);
    try {await send('/my/recipes/' + encodeURIComponent(recipe.id) + '/collections', 'PUT', {collectionIds: selected}); onSaved();} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <Form error={error} onError={setError} className="collection-form" onSubmit={submit}>
    <fieldset><legend>{fil ? 'Mga koleksiyon para sa' : 'Collections for'} {recipe.title}</legend>
      <p className="small muted">{fil ? 'Pumili ng kahit ilan. Kapag wala kang pinili, mananatili ang recipe sa lahat ng naka-save na recipe.' : 'Choose any number. Clearing every choice keeps this recipe in All saved recipes.'}</p>
      <div className="collection-choices">{collections.map(row => <label key={row.id}><input type="checkbox" checked={selected.includes(row.id)} onChange={event => setSelected(current => event.target.checked ? [...current, row.id] : current.filter(id => id !== row.id))} />{row.name}</label>)}</div>
    </fieldset>
    <FormError error={error} />
    <div className="row-actions"><Button type="submit" disabled={busy}>{busy ? (fil ? 'Sine-save…' : 'Saving…') : (fil ? 'I-save ang mga koleksiyon' : 'Save collections')}</Button><Button variant="secondary" onClick={onClose}>{fil ? 'Kanselahin' : 'Cancel'}</Button></div>
  </Form>;
}
function OrganizeDialog({recipe, onClose, onSaved}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const result = useResource('/my/collections');
  return <Modal title={(fil ? 'Ayusin ang ' : 'Organize ') + recipe.title} onClose={onClose}>
    {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : !result.data.length ? <><p>{fil ? 'Gumawa muna ng koleksiyon sa pahina ng mga naka-save. Mananatili ang recipe na ito sa lahat ng naka-save.' : 'Create a collection on your Saved page first. This recipe will stay in All saved recipes.'}</p><Button onClick={onClose}>{fil ? 'Bumalik sa mga naka-save' : 'Back to saved recipes'}</Button></> : <MembershipForm recipe={recipe} collections={result.data} onClose={onClose} onSaved={onSaved} />}
  </Modal>;
}
function DeleteCollectionDialog({collection, onClose, onDeleted}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function remove() {
    if (busy) return; setBusy(true); setError(null);
    try {await send('/my/collections/' + collection.id, 'DELETE'); onDeleted();} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <Modal title={fil ? "Burahin ang koleksiyon na ito?" : "Delete this collection?"} onClose={onClose}><p>{fil ? `Burahin ang “${collection.name}”? Mananatiling naka-save ang mga recipe nito. Hindi na maibabalik ang koleksiyon.` : `Delete “${collection.name}”? Its recipes will stay in All saved recipes. The collection cannot be restored.`}</p><FormError error={error} /><div className="row-actions"><Button variant="secondary" onClick={onClose}>{fil ? 'Panatilihin ang koleksiyon' : 'Keep collection'}</Button><Button className="danger-button" onClick={remove} disabled={busy}>{busy ? (fil ? 'Binubura…' : 'Deleting…') : (fil ? 'Burahin ang koleksiyon' : 'Delete collection')}</Button></div></Modal>;
}

export function SavedCollections() {
  const {language} = useLanguage(); const fil = language === 'fil';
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
    setMessage(fil ? 'Na-save ang koleksiyon.' : 'Collection saved.'); result.reload();
    // A request finishing after Cancel must not close a newer dialog or switch accounts' URLs.
    if (activeDialog.current === request) {setDialog(null); choose(row.id);}
  }
  function deleted(id, request) {
    if (!live.current) return;
    setMessage(fil ? 'Nabura ang koleksiyon. Naka-save pa rin ang mga recipe nito.' : 'Collection deleted. Its recipes are still saved.'); result.reload();
    if (activeDialog.current === request) setDialog(null);
    if (activeSelection.current === id) choose(null);
  }
  function organized(request) {
    if (!live.current) return;
    setMessage(fil ? 'Nabago ang mga koleksiyon ng recipe.' : 'Recipe collections updated.'); result.reload();
    if (activeDialog.current === request) {focusResults.current = true; setDialog(null);}
  }
  const favoriteIds = new Set(favorites.map(recipe => recipe.id));
  const close = () => setDialog(null);
  return <>
    <p role="status" aria-atomic="true" className="small collection-status">{message}</p>
    <div className="pantry-workspace saved-workspace">
      <aside className="collection-rail saved-collection-rail" aria-labelledby="saved-collections-title">
        <h2 id="saved-collections-title">{fil ? 'Iyong mga koleksiyon' : 'Your collections'}</h2><p className="small muted">{fil ? 'Pribado sa iyong account.' : 'Private to your account.'}</p>
        <nav className="saved-collection-nav" aria-label={fil ? "Mga koleksiyon ng naka-save na recipe" : "Saved recipe collections"}>
          <Button variant="ghost" aria-current={!selectedId ? 'page' : undefined} onClick={() => choose(null)}><span>{fil ? 'Lahat ng naka-save na recipe' : 'All saved recipes'}</span><span>{favorites.length}</span></Button>
          {collections.map(row => <Button key={row.id} variant="ghost" aria-current={selectedId === row.id ? 'page' : undefined} onClick={() => choose(row.id)}><span>{row.name}</span><span>{row.recipeIds.filter(id => favoriteIds.has(id)).length}</span></Button>)}
        </nav>
        {result.loading && <p role="status" className="small muted">{fil ? 'Nilo-load ang mga koleksiyon…' : 'Loading collections…'}</p>}
        {result.error && !selectedId && <ErrorState error={result.error} retry={result.reload} />}
        {!result.loading && !result.error && !collections.length && <p className="small muted">{fil ? 'Gumawa ng koleksiyon para sa mga susunod mong lulutuin.' : 'Make a collection for the dishes you want to cook next.'}</p>}
        <Button variant="secondary" disabled={result.loading || !!result.error || collections.length >= 50} onClick={() => openDialog({kind: 'create'})}>{fil ? '+ Bagong koleksiyon' : '+ New collection'}</Button>
        {collections.length >= 50 && <p className="small muted">{fil ? 'Naabot mo na ang limitasyon na 50 koleksiyon.' : 'You have reached the 50-collection limit.'}</p>}
        <p className="small muted">{fil ? 'Kapag inalis ang isang recipe sa mga naka-save, aalisin din ito sa lahat ng koleksiyon.' : 'Removing a recipe from saved also removes it from every collection.'}</p><Button to="/find" variant="ghost">{fil ? 'Maghanap ng ibang recipe →' : 'Find another recipe →'}</Button>
      </aside>
      <section className="saved-results" aria-labelledby="saved-results-title">
        <header className="saved-results-heading"><div><h2 id="saved-results-title" tabIndex={-1} ref={heading}>{selectedId ? selected?.name || (fil ? 'Koleksiyon' : 'Collection') : (fil ? 'Lahat ng naka-save na recipe' : 'All saved recipes')}</h2><p className="small muted">{rows.length} {fil ? 'recipe' : rows.length === 1 ? 'recipe' : 'recipes'}</p></div>
          {selected && <div className="row-actions"><Button variant="secondary" onClick={() => openDialog({kind: 'rename', collection: selected})}>{fil ? 'Palitan ang pangalan ng koleksiyon' : 'Rename collection'}</Button><Button variant="ghost" onClick={() => openDialog({kind: 'delete', collection: selected})}>{fil ? 'Burahin ang koleksiyon' : 'Delete collection'}</Button></div>}
        </header>
        {favoritesLoading ? <Loading /> : favoritesError ? <ErrorState error={favoritesError} retry={() => refreshFavorites().catch(() => {})} /> : selectedId && result.loading ? <Loading /> : selectedId && result.error ? <ErrorState error={result.error} retry={result.reload} /> : selectedId && !selected ? <Notice title={fil ? "Hindi na available ang koleksiyon na ito." : "This collection is no longer available."} action={<Button variant="secondary" onClick={() => choose(null)}>{fil ? 'Tingnan ang lahat ng naka-save na recipe' : 'Show all saved recipes'}</Button>}>{fil ? 'Maaaring nabura ito sa ibang tab.' : 'It may have been deleted in another tab.'}</Notice> : rows.length ? <div className="recipe-list">{rows.map(recipe => <RecipeRow recipe={recipe} mode="saved" key={recipe.id} onSavedChange={() => {setMessage(recipe.title + " removed from saved recipes."); heading.current?.focus();}} extraAction={<Button variant="ghost" className="text-button" aria-label={(fil ? 'Ayusin ang ' : 'Organize ') + recipe.title} onClick={() => openDialog({kind: 'organize', recipe})}>{fil ? 'Ayusin' : 'Organize'}</Button>} />)}</div> : selectedId ? <Notice title={fil ? "Wala pang laman ang koleksiyon na ito." : "Nothing in this collection yet."} action={<Button variant="secondary" onClick={() => choose(null)}>{fil ? 'Pumili mula sa mga naka-save na recipe' : 'Choose from saved recipes'}</Button>}>{fil ? 'Buksan ang lahat ng naka-save na recipe at piliin ang Ayusin upang magdagdag dito.' : 'Open All saved recipes and use Organize to add dishes here.'}</Notice> : <Notice title={fil ? "Handa na ang lagayan mo." : "Your shelf is ready."} action={<Button to="/browse">{fil ? 'Hanapin ang una mong paborito →' : 'Find your first favorite →'}</Button>}>{fil ? 'Mag-save ng recipe na gusto mong lutuin muli.' : 'Save a recipe that you’d like to make again.'}</Notice>}
      </section>
    </div>
    {dialog?.kind === 'create' && <CollectionNameDialog onClose={close} onSaved={row => saved(row, dialog)} />}
    {dialog?.kind === 'rename' && <CollectionNameDialog collection={dialog.collection} onClose={close} onSaved={row => saved(row, dialog)} />}
    {dialog?.kind === 'delete' && <DeleteCollectionDialog collection={dialog.collection} onClose={close} onDeleted={() => deleted(dialog.collection.id, dialog)} />}
    {dialog?.kind === 'organize' && <OrganizeDialog recipe={dialog.recipe} onClose={close} onSaved={() => organized(dialog)} />}
  </>;
}
