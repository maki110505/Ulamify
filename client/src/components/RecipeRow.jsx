import {useResource} from '../hooks/useResource';
import {translateMessage, messageLanguage} from '../lib/formLanguage';
import {translateUi} from '../lib/messages';
import {formatRating} from '../lib/locale';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuth, usePantry } from '../context/AppContext';
import { RecipePhoto } from './RecipePhoto';
import { money } from '../lib/api';
import { Button, Modal, Loading, ErrorState } from './ui';
import { ShoppingListButton } from './ShoppingListButton';
import {ScheduleMealButton} from '../context/MealPlannerContext';
import {useLanguage} from '../context/LanguageContext';
import {translatedRecipe} from '../lib/recipeTranslation';
import {ingredientLabel} from '../lib/ingredientLabels';
export function SaveButton({recipe, compact = false, onChanged}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const {user, favorites, favoritesLoading, toggleFavorite} = useAuth(); const navigate = useNavigate(); const location = useLocation(); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const saved = favorites.some(r => r.id === recipe.id);
  const toggle = async () => {if (!user) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`); setBusy(true); setError(''); try {await toggleFavorite(recipe); onChanged?.(!saved);} catch (e) {setError(e.message);} finally {setBusy(false);}};
  return <div className="save-control"><Button variant={compact ? 'ghost' : 'secondary'} onClick={toggle} disabled={busy || favoritesLoading} aria-pressed={saved}>{favoritesLoading ? (translateUi("Loading saved recipes…", language)) : busy ? (translateUi("Saving…", language)) : saved ? compact ? (translateUi("Remove from saved", language)) : (translateUi("Saved ✓", language)) : (translateUi("Save recipe", language))}</Button>{error && <p className="field-error small" role="alert" lang={messageLanguage(error, language)}>{translateMessage(error, language)}</p>}</div>;
}
function IngredientGroup({names, missing = false}) {
  const {language} = useLanguage();
  names = names.map(name => ingredientLabel(name, language));
  const label = missing ? (translateUi("Missing", language)) : (translateUi("You have", language));
  return <div className="ingredient-comparison">
    <p className="small"><strong>{label}:</strong> {names.length ? names.slice(0, 3).join(', ') : missing ? (translateUi("All ingredient names matched.", language)) : (translateUi("No ingredients matched.", language))}</p>
    {names.length > 3 && <details>
      <summary className="small">{language === "fil" ? `Tingnan ang ${names.length - 3} pang ${missing ? "kulang" : "tugmang"} sangkap` : `Show ${names.length - 3} more ${missing ? "missing" : "matched"} ingredients`}</summary>
      <ul className="small muted">{names.slice(3).map(name => <li key={name}>{name}</li>)}</ul>
    </details>}
  </div>;
}

export function RecipeRow({recipe, mode = 'default', extraAction, onSavedChange}) {
  const {language} = useLanguage(); const view = translatedRecipe(recipe, language); const shown = view.recipe; const contentLanguage = view.translated ? language : recipe.originalLanguage || "";
  const [quantitiesOpen, setQuantitiesOpen] = useState(false);
  const {normalize} = usePantry();
  const match = recipe.match;
  return <article className="recipe-row">
    <Link to={`/recipes/${recipe.id}`} className="recipe-image-link" tabIndex={-1} aria-hidden="true">
      <RecipePhoto key={recipe.id + recipe.image} className="recipe-photo" image={recipe.image} photo={recipe.photo} sizes="(max-width: 767px) 100vw, 180px" alt="" width="180" height="156" loading="lazy" />
    </Link>
    <div className="recipe-summary">
      <h3 lang={contentLanguage}><Link to={`/recipes/${recipe.id}`}>{shown.title}</Link></h3>
      <Link className="small muted" to={`/cooks/${recipe.author.id}`}>{translateUi("by", language)} {recipe.author.displayName}</Link>
      <p className="small">{recipe.ratingCount ? `${formatRating(recipe.rating, language)} (${recipe.ratingCount} ${translateUi("reviews", language)})` : (translateUi("Be the first to review", language))}</p>
      <p className="small muted">{recipe.time} min · {money(recipe.cost, language)} {translateUi("per recipe", language)} · {recipe.servings} {translateUi("servings", language)}</p>
      {mode === 'saved' && <SaveButton recipe={recipe} compact onChanged={onSavedChange} />}
      {extraAction}
      <ScheduleMealButton recipe={recipe} />
    </div>
    <div className="recipe-match">
      {match ? <><strong>{match.matchPercentage}%</strong><p className="small">{match.matchedCount} {translateUi("of", language)} {match.totalIngredients} {translateUi("ingredients matched", language)}</p></> :
        mode === 'saved' ? <><strong className="saved-label">{translateUi("Saved", language)}</strong><p className="small muted">{translateUi("In your recipe shelf", language)}</p></> :
        <><strong>{recipe.ratingCount ? formatRating(recipe.rating, language) : (translateUi("New", language))}</strong><p className="small muted">{recipe.trusted ? (translateUi("Trusted recipe", language)) : (translateUi("Community recipe", language))}</p></>}
      <Link to={`/recipes/${recipe.id}`}>{translateUi("View recipe →", language)}</Link>
    </div>
    {match && <div className="match-breakdown">
      <IngredientGroup names={match.matched} />
      <IngredientGroup names={match.missing} missing />
      {match.missing.length > 0 && <button type="button" className="text-button small" onClick={() => setQuantitiesOpen(true)}>{translateUi("Check missing quantities", language)}</button>}
      {match.missing.length > 0 && <ShoppingListButton recipe={recipe} missing={match.missing} />}
    </div>}
    {quantitiesOpen && <Modal title={(translateUi("Missing ingredients for ", language)) + recipe.title} onClose={() => setQuantitiesOpen(false)}>
      <MissingQuantities recipe={recipe} missing={match.missing} />
      <Button to={`/recipes/${recipe.id}`}>{translateUi("Open full recipe →", language)}</Button>
      <Button variant="secondary" onClick={() => setQuantitiesOpen(false)}>{translateUi("Back to matches", language)}</Button>
    </Modal>}
  </article>;
}

function MissingQuantities({recipe, missing}) {
  const {language} = useLanguage(); const {normalize} = usePantry();
  const resource = useResource(recipe.summary ? '/recipes/' + encodeURIComponent(recipe.id) : null);
  if (resource.loading) return <Loading />;
  if (resource.error) return <ErrorState error={resource.error} retry={resource.reload} />;
  const full = recipe.summary ? resource.data : recipe;
  return <><p>{translateUi('For {count} servings. Check what you need before shopping.', language, {count: full.servings})}</p>
    <ul>{missing.map(name => {const ingredient = full.ingredients.find(item => normalize(item.name) === name); return <li key={name}>{ingredient?.quantity} {ingredientLabel(name, language)}</li>;})}</ul>
    <ShoppingListButton recipe={full} missing={missing} /></>;
}
