import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { RecipeRow } from '../components/RecipeRow';
import { RecipePhoto } from '../components/RecipePhoto';
import { ProfileEditor } from '../components/ProfileEditor';
import { Button, ErrorState, FormError, Heading, Loading, Modal, Notice } from '../components/ui';
import { send } from '../lib/api';

export function Saved() {
  const {user, ready, favorites, authError, favoritesLoading, favoritesError, refreshFavorites, refreshSession} = useAuth();
  useEffect(() => {if (user?.id) refreshFavorites().catch(() => {});}, [user?.id, refreshFavorites]);
  return <div className="section saved-page"><Heading eyebrow="Your recipe shelf" title="Keep the good ones close." description="A few favorites for busy evenings, slow Sundays, and everything in between." />{!ready ? <Loading /> : !user && authError ? <ErrorState error={authError} retry={refreshSession} /> : !user ? <Notice title="A shelf for your favorites." action={<Button to="/login?next=%2Fsaved">Log in to save recipes →</Button>}>Keep your favorites together in your Ulamify kitchen.</Notice> : favoritesLoading ? <Loading /> : favoritesError ? <ErrorState error={favoritesError} retry={() => refreshFavorites().catch(() => {})} /> : <div className="pantry-workspace"><aside className="collection-rail"><p className="eyebrow">Your collection</p><h3>All saved recipes · {favorites.length}</h3><hr /><p className="small muted">Saved recipes stay here so you can find them when it’s time to cook.</p><Button to="/find" variant="secondary">Find another recipe →</Button></aside><div className="recipe-list">{favorites.length ? favorites.map(recipe => <RecipeRow recipe={recipe} mode="saved" key={recipe.id} />) : <Notice title="Your shelf is ready." action={<Button to="/browse">Find your first favorite →</Button>}>Save a recipe that you’d like to make again.</Notice>}</div></div>}</div>;
}
export function MyRecipes() {
  const result = useResource('/my/recipes'); const {user, logout, refreshFavorites} = useAuth(); const [selected, setSelected] = useState(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function remove() {setBusy(true); setError(null); try {await send(`/recipes/${selected.id}`, 'DELETE'); setSelected(null); result.reload(); await refreshFavorites();} catch (e) {setError(e);} finally {setBusy(false);}}
  async function signOut() {try {await logout();} catch (e) {setError(e);}}
  return <div className="section manage-page"><div className="heading-with-action"><Heading eyebrow="Your kitchen" title={<>A notebook full<br />of good food.</>} description="Manage the recipes you’ve shared with the community." /><Button to="/share">Share a recipe →</Button></div>{result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : result.data.length ? <div className="owner-list">{result.data.map(recipe => <article className="owner-row" key={recipe.id}><RecipePhoto key={recipe.id + recipe.image} image={recipe.image} photo={recipe.photo} alt="" sizes="220px" width="220" height="154" /><div><h2><Link to={`/recipes/${recipe.id}`}>{recipe.title}</Link></h2><p className="muted">{recipe.ratingCount ? `${recipe.rating.toFixed(1)} / 5 · ${recipe.ratingCount} reviews` : 'No reviews yet'}</p></div><span>Published</span><div className="row-actions"><Button to={`/recipes/${recipe.id}/edit`} variant="secondary">Edit</Button><Button variant="ghost" onClick={() => {setError(null); setSelected(recipe);}}>Delete</Button></div></article>)}</div> : <Notice title="Your first recipe belongs here." action={<Button to="/share">Share a home favorite →</Button>}>A simple everyday dish can become someone else’s new favorite.</Notice>}<p className="small muted">You can edit or delete your recipes. Administrators can remove recipes during moderation.</p><Button variant="secondary" to={'/cooks/' + user.id}>View my profile</Button><FormError error={!selected ? error : null} /><Button className="text-button" variant="ghost" onClick={signOut}>Log out</Button>{selected && <Modal title="Delete this recipe?" onClose={() => setSelected(null)}><p>{selected.title} will be removed along with its reviews. This cannot be undone.</p><FormError error={error} /><Button variant="secondary" onClick={() => setSelected(null)}>Keep recipe</Button><Button className="danger-button" onClick={remove} disabled={busy}>{busy ? 'Removing…' : 'Delete recipe'}</Button></Modal>}</div>;
}
export function Profile() {
  const {id} = useParams(); const result = useResource(`/users/${encodeURIComponent(id)}`);
  if (result.loading) return <div className="section"><Loading /></div>;
  if (result.error) return <div className="section"><ErrorState error={result.error} retry={result.reload} /></div>;
  const cook = result.data; const first = cook.displayName.split(' ')[0];
  return <div className="section profile-page"><header className="profile-masthead"><div className="profile-monogram"><strong>{cook.displayName.split(' ').map(s => s[0]).slice(0, 2).join('')}</strong><span className="eyebrow">Home cook</span></div><div><h1>{first}’s kitchen.</h1><p>{cook.displayName} · @{cook.username}{cook.location ? ` · ${cook.location}` : ''}</p><ProfileEditor cook={cook} onSaved={result.reload} /><p className="small muted">{cook.recipes.length} recipes shared</p></div></header><div className="pantry-workspace"><aside className="profile-story"><p className="eyebrow">From my kitchen</p>{cook.bio && <p>{cook.bio}</p>}</aside><section><h2>Recipes from {first}</h2><div className="recipe-list">{cook.recipes.length ? cook.recipes.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />) : <p className="muted">Nothing shared just yet.</p>}</div></section></div></div>;
}
export function Community() {
  const [params, setParams] = useSearchParams();
  const maxCost = params.get('maxCost') ?? '150';
  const maxTime = params.get('maxTime') ?? '30';
  const query = new URLSearchParams({
    ...(maxCost !== '' ? {maxCost} : {}),
    ...(maxTime !== '' ? {maxTime} : {}),
  });
  const result = useResource('/dashboard?' + query);
  function apply(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setParams(values, {replace: true});
  }
  const data = result.data;
  return <div className="section dashboard-page">
    <Heading eyebrow="Community / Dashboard" title="What’s cooking?" description="Recipe and ingredient activity from the Ulamify community." />
    {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : <>
    <dl className="community-totals">
      {[['Recipes shared', data.recipeCount], ['Cook profiles', data.cookCount], ['Ingredient searches', data.searchCount]].map(([label, count]) =>
        <div key={label}><dt className="eyebrow">{label}</dt><dd>{count}</dd></div>)}
    </dl>
    <div className="dashboard-columns">
      <section aria-labelledby="top-rated-title">
        <h2 id="top-rated-title">Top rated recipes</h2>
        <p className="small muted">At least 5 ratings · highest average first</p>
        <div className="recipe-list">{data.topRated.length
          ? data.topRated.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />)
          : <Notice title="Community favorites are still taking shape.">Recipes appear here after receiving at least five ratings.</Notice>}</div>
      </section>
      <aside className="ingredient-trends" aria-labelledby="trends-title">
        <h2 id="trends-title">What’s in<br />everyone’s pantry?</h2>
        <p className="small muted">Most searched ingredients · all time</p>
        {data.ingredients.length ? data.ingredients.map(({name, count}) =>
          <div className="ingredient-trend" key={name}><p><span>{name}</span><span>{count}</span></p>
            <meter min={0} max={data.ingredients[0].count} value={count} aria-label={name + ': ' + count + ' searches'} />
          </div>) : <p className="muted">Ingredient trends appear after someone searches with a pantry.</p>}
      </aside>
    </div>
    <section className="dashboard-picks" aria-labelledby="picks-title">
      <h2 id="picks-title">Cook to your budget and time</h2>
      <form className="dashboard-filters" onSubmit={apply}>
        <div className="field"><label htmlFor="dashboard-budget">Maximum recipe cost (₱)</label>
          <input id="dashboard-budget" name="maxCost" type="number" min="0" max="100000" step="0.01" defaultValue={maxCost} placeholder="Any budget" />
        </div>
        <div className="field"><label htmlFor="dashboard-time">Maximum cooking time (minutes)</label>
          <input id="dashboard-time" name="maxTime" type="number" min="1" max="1440" step="1" defaultValue={maxTime} placeholder="Any duration" />
        </div>
        <Button type="submit">Find recipes</Button>
      </form>
      <p className="small muted">Estimated cost for the whole recipe. Showing up to six dishes, lowest cost first.</p>
      <div className="recipe-list">{data.picks.length
        ? data.picks.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />)
        : <Notice title="No recipes within these limits.">Try increasing the budget or cooking time.</Notice>}</div>
    </section>
    <section className="recent-recipes" aria-labelledby="recent-title">
      <h2 id="recent-title">Recently shared</h2>
      {data.recent.length ? data.recent.map(recipe =>
        <Link to={'/recipes/' + recipe.id} key={recipe.id}>{recipe.title} · {recipe.author.displayName}</Link>)
        : <p className="muted">The first published recipes will appear here.</p>}
    </section>
    </>}
  </div>;
}
