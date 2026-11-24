import { useEffect, useState } from 'react';
import {useLanguage} from '../context/LanguageContext';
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
  const {language} = useLanguage(); const fil = language === 'fil';
  const {user, ready, authError, refreshFavorites, refreshSession} = useAuth();
  useEffect(() => {if (user?.id) refreshFavorites().catch(() => {});}, [user?.id, refreshFavorites]);
  return <div className="section saved-page"><Heading eyebrow={fil ? "Iyong mga naka-save na recipe" : "Your recipe shelf"} title={fil ? "Itago ang mga paborito mo." : "Keep the good ones close."} description={fil ? "Mga paborito para sa abalang gabi, tahimik na Linggo, at iba pang araw." : "A few favorites for busy evenings, slow Sundays, and everything in between."} />{!ready ? <Loading /> : !user && authError ? <ErrorState error={authError} retry={refreshSession} /> : !user ? <Notice title={fil ? 'Lalagyan ng iyong mga paborito.' : 'A shelf for your favorites.'} action={<Button to="/login?next=%2Fsaved">{fil ? 'Mag-log in para mag-save ng recipe →' : 'Log in to save recipes →'}</Button>}>{fil ? 'Itago ang iyong mga paborito sa iyong Ulamify kitchen.' : 'Keep your favorites together in your Ulamify kitchen.'}</Notice> : <SavedCollections key={user.id} />}</div>;
}
export function MyRecipes() {
  const {language} = useLanguage(); const fil = language === 'fil';
  const result = useResource('/my/recipes'); const {user, logout, refreshFavorites} = useAuth(); const [selected, setSelected] = useState(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(null);
  async function remove() {setBusy(true); setError(null); try {await send(`/recipes/${selected.id}`, 'DELETE'); setSelected(null); result.reload(); await refreshFavorites();} catch (e) {setError(e);} finally {setBusy(false);}}
  async function signOut() {try {await logout();} catch (e) {setError(e);}}
  return <div className="section manage-page"><div className="heading-with-action"><Heading eyebrow={fil ? "Iyong kusina" : "Your kitchen"} title={fil ? <>Mga recipe<br />mula sa kusina mo.</> : <>A notebook full<br />of good food.</>} description={fil ? "Pamahalaan ang mga recipe na ibinahagi mo sa komunidad." : "Manage the recipes you’ve shared with the community."} /><Button to="/share">{fil ? "Magbahagi ng recipe →" : "Share a recipe →"}</Button></div>{result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : result.data.length ? <div className="owner-list">{result.data.map(recipe => <article className="owner-row" key={recipe.id}><RecipePhoto key={recipe.id + recipe.image} image={recipe.image} photo={recipe.photo} alt="" sizes="220px" width="220" height="154" /><div><h2><Link to={`/recipes/${recipe.id}`}>{recipe.title}</Link></h2><p className="muted">{recipe.ratingCount ? `${recipe.rating.toFixed(1)} / 5 · ${recipe.ratingCount} reviews` : (fil ? 'Wala pang review' : 'No reviews yet')}</p></div><span>{fil ? "Naibahagi" : "Published"}</span><div className="row-actions"><Button to={`/recipes/${recipe.id}/edit`} variant="secondary">{fil ? "Baguhin" : "Edit"}</Button><Button variant="ghost" onClick={() => {setError(null); setSelected(recipe);}}>{fil ? "Burahin" : "Delete"}</Button></div></article>)}</div> : <Notice title={fil ? "Dito ilalagay ang una mong recipe." : "Your first recipe belongs here."} action={<Button to="/share">{fil ? 'Ibahagi ang paborito sa bahay →' : 'Share a home favorite →'}</Button>}>{fil ? 'Ang simpleng pang-araw-araw na ulam ay maaaring maging paborito rin ng iba.' : 'A simple everyday dish can become someone else’s new favorite.'}</Notice>}<p className="small muted">{fil ? 'Maaari mong baguhin o burahin ang mga recipe mo. Maaari ring mag-alis ng recipe ang mga administrator sa pagmo-moderate.' : 'You can edit or delete your recipes. Administrators can remove recipes during moderation.'}</p><Button variant="secondary" to={'/cooks/' + user.id}>{fil ? "Tingnan ang profile ko" : "View my profile"}</Button><FormError error={!selected ? error : null} /><Button className="text-button" variant="ghost" onClick={signOut}>{fil ? "Mag-log out" : "Log out"}</Button>{selected && <Modal title={fil ? "Burahin ang recipe na ito?" : "Delete this recipe?"} onClose={() => setSelected(null)}><p>{fil ? `Buburahin ang ${selected.title} at ang mga review nito. Hindi na ito maibabalik.` : `${selected.title} will be removed along with its reviews. This cannot be undone.`}</p><FormError error={error} /><Button variant="secondary" onClick={() => setSelected(null)}>{fil ? "Panatilihin ang recipe" : "Keep recipe"}</Button><Button className="danger-button" onClick={remove} disabled={busy}>{busy ? (fil ? 'Binubura…' : 'Removing…') : (fil ? 'Burahin ang recipe' : 'Delete recipe')}</Button></Modal>}</div>;
}
export function Profile() {
  const {language} = useLanguage(); const fil = language === 'fil';
  const {id} = useParams(); const result = useResource(`/users/${encodeURIComponent(id)}`);
  if (result.loading) return <div className="section"><Loading /></div>;
  if (result.error) return <div className="section"><ErrorState error={result.error} retry={result.reload} /></div>;
  const cook = result.data; const first = cook.displayName.split(' ')[0];
  return <div className="section profile-page"><header className="profile-masthead"><div className="profile-monogram"><strong>{cook.displayName.split(' ').map(s => s[0]).slice(0, 2).join('')}</strong><span className="eyebrow">{fil ? "Kusinero sa bahay" : "Home cook"}</span></div><div><h1>{fil ? `Kusina ni ${first}.` : `${first}’s kitchen.`}</h1><p>{cook.displayName} · @{cook.username}{cook.location ? ` · ${cook.location}` : ''}</p><ProfileEditor cook={cook} onSaved={result.reload} /><p className="small muted">{cook.recipes.length} {fil ? 'recipe na ibinahagi' : 'recipes shared'}</p></div></header><div className="pantry-workspace"><aside className="profile-story"><p className="eyebrow">{fil ? "Mula sa aking kusina" : "From my kitchen"}</p>{cook.bio && <p>{cook.bio}</p>}</aside><section><h2>{fil ? 'Mga recipe ni' : 'Recipes from'} {first}</h2><div className="recipe-list">{cook.recipes.length ? cook.recipes.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />) : <p className="muted">{fil ? "Wala pang naibabahaging recipe." : "Nothing shared just yet."}</p>}</div></section></div></div>;
}
export function Community() {
  const {language} = useLanguage(); const fil = language === 'fil';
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
    <Heading eyebrow={fil ? "Komunidad / Dashboard" : "Community / Dashboard"} title={fil ? "Ano ang niluluto?" : "What’s cooking?"} description={fil ? "Mga recipe at paghahanap ng sangkap sa komunidad ng Ulamify." : "Recipe and ingredient activity from the Ulamify community."} />
    {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : <>
    <dl className="community-totals">
      {[[fil ? 'Mga recipe' : 'Recipes shared', data.recipeCount], [fil ? 'Mga kusinero' : 'Cook profiles', data.cookCount], [fil ? 'Paghahanap ng sangkap' : 'Ingredient searches', data.searchCount]].map(([label, count]) =>
        <div key={label}><dt className="eyebrow">{label}</dt><dd>{count}</dd></div>)}
    </dl>
    <div className="dashboard-columns">
      <section aria-labelledby="top-rated-title">
        <h2 id="top-rated-title">{fil ? "Mga recipe na may pinakamataas na rating" : "Top rated recipes"}</h2>
        <p className="small muted">{fil ? "Hindi bababa sa 5 rating · pinakamataas na average muna" : "At least 5 ratings · highest average first"}</p>
        <div className="recipe-list">{data.topRated.length
          ? data.topRated.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />)
          : <Notice title={fil ? "Wala pang sapat na rating ang mga paborito ng komunidad." : "Community favorites are still taking shape."}>{fil ? 'Lalabas dito ang mga recipe na may hindi bababa sa limang rating.' : 'Recipes appear here after receiving at least five ratings.'}</Notice>}</div>
      </section>
      <aside className="ingredient-trends" aria-labelledby="trends-title">
        <h2 id="trends-title">What’s in<br />everyone’s pantry?</h2>
        <p className="small muted">{fil ? "Mga sangkap na pinakamadalas hanapin" : "Most searched ingredients · all time"}</p>
        {data.ingredients.length ? data.ingredients.map(({name, count}) =>
          <div className="ingredient-trend" key={name}><p><span>{ingredientLabel(name, language)}</span><span>{count}</span></p>
            <meter min={0} max={data.ingredients[0].count} value={count} aria-label={ingredientLabel(name, language) + ': ' + count + (fil ? ' paghahanap' : ' searches')} />
          </div>) : <p className="muted">{fil ? 'Lalabas ang mga madalas hanaping sangkap kapag may gumamit ng paghahanap.' : 'Ingredient trends appear after someone searches with a pantry.'}</p>}
      </aside>
    </div>
    <section className="dashboard-picks" aria-labelledby="picks-title">
      <h2 id="picks-title">{fil ? "Magluto ayon sa badyet at oras" : "Cook to your budget and time"}</h2>
      <form className="dashboard-filters" onSubmit={apply}>
        <div className="field"><label htmlFor="dashboard-budget">{fil ? "Pinakamataas na gastos (₱)" : "Maximum recipe cost (₱)"}</label>
          <input id="dashboard-budget" name="maxCost" type="number" min="0" max="100000" step="0.01" defaultValue={maxCost} placeholder={fil ? "Kahit anong badyet" : "Any budget"} />
        </div>
        <div className="field"><label htmlFor="dashboard-time">{fil ? "Pinakamahabang oras ng pagluluto (minuto)" : "Maximum cooking time (minutes)"}</label>
          <input id="dashboard-time" name="maxTime" type="number" min="1" max="1440" step="1" defaultValue={maxTime} placeholder={fil ? "Kahit anong oras" : "Any duration"} />
        </div>
        <Button type="submit">{fil ? "Maghanap ng recipe" : "Find recipes"}</Button>
      </form>
      <p className="small muted">{fil ? "Tinatayang gastos para sa buong recipe. Hanggang anim na ulam ang ipinapakita, pinakamababang gastos muna." : "Estimated cost for the whole recipe. Showing up to six dishes, lowest cost first."}</p>
      <div className="recipe-list">{data.picks.length
        ? data.picks.map(recipe => <RecipeRow key={recipe.id} recipe={recipe} />)
        : <Notice title={fil ? "Walang recipe sa loob ng mga limitasyong ito." : "No recipes within these limits."}>{fil ? 'Subukang dagdagan ang badyet o oras ng pagluluto.' : 'Try increasing the budget or cooking time.'}</Notice>}</div>
    </section>
    <section className="recent-recipes" aria-labelledby="recent-title">
      <h2 id="recent-title">{fil ? "Kamakailang ibinahagi" : "Recently shared"}</h2>
      {data.recent.length ? data.recent.map(recipe =>
        <Link to={'/recipes/' + recipe.id} key={recipe.id}>{recipe.title} · {recipe.author.displayName}</Link>)
        : <p className="muted">{fil ? "Dito lalabas ang mga unang naibahaging recipe." : "The first published recipes will appear here."}</p>}
    </section>
    </>}
  </div>;
}
