import {RecipePagination} from '../components/RecipePagination';
import {calendarWords} from '../lib/mealCalendar';
import {translateUi} from '../lib/messages';
import {formatNumber, formatRating} from '../lib/locale';
import {translatedRecipe} from '../lib/recipeTranslation';
import { useEffect, useState } from 'react';
import {useText} from '../context/LanguageContext';
import {ingredientLabel} from '../lib/ingredientLabels';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { RecipeRow } from '../components/RecipeRow';
import { RecipePhoto } from '../components/RecipePhoto';
import { SavedCollections } from '../components/SavedCollections';
import { ProfileEditor } from '../components/ProfileEditor';
import { Button, ErrorState, FormError, Heading, Loading, Modal, Notice } from '../components/ui';
import { send } from '../lib/api';

export function Saved() {
  const {language, t} = useText(); const fil = language === 'fil';
  const {user, ready, authError, refreshFavorites, refreshSession} = useAuth();
  useEffect(() => {if (user?.id) refreshFavorites().catch(() => {});}, [user?.id, refreshFavorites]);
  return <div className="section saved-page"><Button to="/calendar" variant="secondary">{calendarWords[language].name} →</Button><Heading eyebrow={translateUi("Your recipe shelf", language)} title={translateUi("Keep the good ones close.", language)} description={translateUi("A few favorites for busy evenings, slow Sundays, and everything in between.", language)} />{!ready ? <Loading /> : !user && authError ? <ErrorState error={authError} retry={refreshSession} /> : !user ? <Notice title={translateUi("A shelf for your favorites.", language)} action={<Button to="/login?next=%2Fsaved">{translateUi("Log in to save recipes →", language)}</Button>}>{translateUi("Keep your favorites together in your Ulamify kitchen.", language)}</Notice> : <SavedCollections key={user.id} />}</div>;
}
export function MyRecipes() {
  const {language, t} = useText(); const fil = language === 'fil';
  const [params, setParams] = useSearchParams();
  const result = useResource('/recipe-summaries?' + new URLSearchParams({scope: 'mine', sort: 'recent', language, page: params.get('page') || '1'})); const {user, logout, refreshFavorites} = useAuth(); const [selected, setSelected] = useState(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function remove() {setBusy(true); setError(null); try {await send(`/recipes/${selected.id}`, 'DELETE'); setSelected(null); result.reload(); await refreshFavorites();} catch (e) {setError(e);} finally {setBusy(false);}}
  async function signOut() {try {await logout();} catch (e) {setError(e);}}
  return <div className="section manage-page"><Button to="/calendar" variant="secondary">{calendarWords[language].name} →</Button><div className="heading-with-action"><Heading eyebrow={translateUi("Your kitchen", language)} title={t("A notebook full of good food.")} description={translateUi("Manage the recipes you’ve shared with the community.", language)} /><Button to="/share">{translateUi("Share a recipe →", language)}</Button></div>{result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : result.data.items.length ? <div className="owner-list">{result.data.items.map(recipe => <article className="owner-row" key={recipe.id}><RecipePhoto key={recipe.id + recipe.image} image={recipe.image} photo={recipe.photo} alt="" sizes="220px" width="220" height="154" /><div><h2 lang={recipe.originalLanguage || ""}><Link to={`/recipes/${recipe.id}`}>{recipe.title}</Link></h2><p className="muted">{recipe.ratingCount ? `${formatRating(recipe.rating, language)} / 5 · ${recipe.ratingCount} ${translateUi("reviews", language)}` : (translateUi("No reviews yet", language))}</p></div><span>{translateUi("Published", language)}</span><div className="row-actions"><Button to={`/recipes/${recipe.id}/edit`} variant="secondary">{translateUi("Edit", language)}</Button><Button variant="ghost" onClick={() => {setError(null); setSelected(recipe);}}>{translateUi("Delete", language)}</Button></div></article>)}</div> : <Notice title={translateUi("Your first recipe belongs here.", language)} action={<Button to="/share">{translateUi("Share a home favorite →", language)}</Button>}>{translateUi("A simple everyday dish can become someone else’s new favorite.", language)}</Notice>}<RecipePagination data={result.data} onPage={page => setParams({page: String(page)})} /><p className="small muted">{translateUi("You can edit or delete your recipes. Administrators can remove recipes during moderation.", language)}</p><Button variant="secondary" to={'/cooks/' + user.id}>{translateUi("View my profile", language)}</Button><FormError error={!selected ? error : null} /><Button className="text-button" variant="ghost" onClick={signOut}>{translateUi("Log out", language)}</Button>{selected && <Modal title={translateUi("Delete this recipe?", language)} onClose={() => setSelected(null)}><p>{t("{title} will be removed along with its reviews. This cannot be undone.", {title: selected.title})}</p><FormError error={error} /><Button variant="secondary" onClick={() => setSelected(null)}>{translateUi("Keep recipe", language)}</Button><Button className="danger-button" onClick={remove} disabled={busy}>{busy ? (translateUi("Removing…", language)) : (translateUi("Delete recipe", language))}</Button></Modal>}</div>;
}
export function Profile() {
  const {language, t} = useText(); const fil = language === 'fil';
  const [params, setParams] = useSearchParams();
  const {id} = useParams();
  const recipes = useResource('/recipe-summaries?' + new URLSearchParams({authorId: id, language, sort: 'recent', page: params.get('page') || '1'}));
  const result = useResource(`/users/${encodeURIComponent(id)}?profile=1`);
  if (result.loading) return <div className="section"><Loading /></div>;
  if (result.error) return <div className="section"><ErrorState error={result.error} retry={result.reload} /></div>;
  const cook = result.data; const first = cook.displayName.split(' ')[0];
  return <div className="section profile-page"><header className="profile-masthead"><div className="profile-monogram"><strong>{cook.displayName.split(' ').map(s => s[0]).slice(0, 2).join('')}</strong><span className="eyebrow">{translateUi("Home cook", language)}</span></div><div><h1>{t("{name}’s kitchen.", {name: first})}</h1><p>{cook.displayName} · @{cook.username}{cook.location ? ` · ${cook.location}` : ''}</p><ProfileEditor cook={cook} onSaved={result.reload} /><p className="small muted">{cook.recipeCount ?? cook.recipes?.length ?? 0} {translateUi("recipes shared", language)}</p></div></header><div className="pantry-workspace"><aside className="profile-story"><p className="eyebrow">{translateUi("From my kitchen", language)}</p>{cook.bio && <p lang="">{cook.bio}</p>}</aside><section><h2>{translateUi("Recipes from", language)} {first}</h2><div className="recipe-list">{recipes.loading ? <Loading /> : recipes.error ? <ErrorState error={recipes.error} retry={recipes.reload} /> : (recipes.data?.items.length || 0) ? recipes.data.items.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />) : <p className="muted">{translateUi("Nothing shared just yet.", language)}</p>}</div><RecipePagination data={recipes.data} onPage={page => setParams({page: String(page)})} /></section></div></div>;
}
export function Community() {
  const {language, t} = useText(); const fil = language === 'fil';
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
    <Heading eyebrow={translateUi("Community / Dashboard", language)} title={translateUi("What’s cooking?", language)} description={translateUi("Recipe and ingredient activity from the Ulamify community.", language)} />
    {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : <>
    <dl className="community-totals">
      {[[translateUi("Recipes shared", language), data.recipeCount], [translateUi("Cook profiles", language), data.cookCount], [translateUi("Ingredient searches", language), data.searchCount]].map(([label, count]) =>
        <div key={label}><dt className="eyebrow">{label}</dt><dd>{formatNumber(count, language)}</dd></div>)}
    </dl>
    <div className="dashboard-columns">
      <section aria-labelledby="top-rated-title">
        <h2 id="top-rated-title">{translateUi("Top rated recipes", language)}</h2>
        <p className="small muted">{translateUi("At least 5 ratings · highest average first", language)}</p>
        <div className="recipe-list">{data.topRated.length
          ? data.topRated.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />)
          : <Notice title={translateUi("Community favorites are still taking shape.", language)}>{translateUi("Recipes appear here after receiving at least five ratings.", language)}</Notice>}</div>
      </section>
      <aside className="ingredient-trends" aria-labelledby="trends-title">
        <h2 id="trends-title">{t("What’s in everyone’s pantry?")}</h2>
        <p className="small muted">{translateUi("Most searched ingredients · all time", language)}</p>
        {data.ingredients.length ? data.ingredients.map(({name, count}) =>
          <div className="ingredient-trend" key={name}><p><span>{ingredientLabel(name, language)}</span><span>{count}</span></p>
            <meter min={0} max={data.ingredients[0].count} value={count} aria-label={ingredientLabel(name, language) + ': ' + count + (translateUi(" searches", language))} />
          </div>) : <p className="muted">{translateUi("Ingredient trends appear after someone searches with a pantry.", language)}</p>}
      </aside>
    </div>
    <section className="dashboard-picks" aria-labelledby="picks-title">
      <h2 id="picks-title">{translateUi("Cook to your budget and time", language)}</h2>
      <form className="dashboard-filters" onSubmit={apply}>
        <div className="field"><label htmlFor="dashboard-budget">{translateUi("Maximum recipe cost (₱)", language)}</label>
          <input id="dashboard-budget" name="maxCost" type="number" min="0" max="100000" step="0.01" defaultValue={maxCost} placeholder={translateUi("Any budget", language)} />
        </div>
        <div className="field"><label htmlFor="dashboard-time">{translateUi("Maximum cooking time (minutes)", language)}</label>
          <input id="dashboard-time" name="maxTime" type="number" min="1" max="1440" step="1" defaultValue={maxTime} placeholder={translateUi("Any duration", language)} />
        </div>
        <Button type="submit">{translateUi("Find recipes", language)}</Button>
      </form>
      <p className="small muted">{translateUi("Estimated cost for the whole recipe. Showing up to six dishes, lowest cost first.", language)}</p>
      <div className="recipe-list">{data.picks.length
        ? data.picks.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />)
        : <Notice title={translateUi("No recipes within these limits.", language)}>{translateUi("Try increasing the budget or cooking time.", language)}</Notice>}</div>
    </section>
    <section className="recent-recipes" aria-labelledby="recent-title">
      <h2 id="recent-title">{translateUi("Recently shared", language)}</h2>
      {data.recent.length ? data.recent.map(recipe =>
        <Link lang={translatedRecipe(recipe, language).translated ? language : recipe.originalLanguage || ''} to={'/recipes/' + recipe.id} key={recipe.id}>{translatedRecipe(recipe, language).recipe.title} · {recipe.author.displayName}</Link>)
        : <p className="muted">{translateUi("The first published recipes will appear here.", language)}</p>}
    </section>
    </>}
  </div>;
}
