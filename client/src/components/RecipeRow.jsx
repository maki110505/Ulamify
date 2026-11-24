import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuth, usePantry } from '../context/AppContext';
import { RecipePhoto } from './RecipePhoto';
import { money } from '../lib/api';
import { Button, Modal } from './ui';
import { ShoppingListButton } from './ShoppingListButton';
import {useLanguage} from '../context/LanguageContext';
import {translatedRecipe} from '../lib/recipeTranslation';
import {ingredientLabel} from '../lib/ingredientLabels';
export function SaveButton({recipe, compact = false, onChanged}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const {user, favorites, favoritesLoading, toggleFavorite} = useAuth(); const navigate = useNavigate(); const location = useLocation(); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const saved = favorites.some(r => r.id === recipe.id);
  const toggle = async () => {if (!user) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`); setBusy(true); setError(''); try {await toggleFavorite(recipe); onChanged?.(!saved);} catch (e) {setError(e.message);} finally {setBusy(false);}};
  return <div className="save-control"><Button variant={compact ? 'ghost' : 'secondary'} onClick={toggle} disabled={busy || favoritesLoading} aria-pressed={saved}>{favoritesLoading ? (fil ? 'Nilo-load ang mga naka-save…' : 'Loading saved recipes…') : busy ? (fil ? 'Sine-save…' : 'Saving…') : saved ? compact ? (fil ? 'Alisin sa mga naka-save' : 'Remove from saved') : (fil ? 'Naka-save ✓' : 'Saved ✓') : (fil ? 'I-save ang recipe' : 'Save recipe')}</Button>{error && <p className="field-error small" role="alert">{error}</p>}</div>;
}
function IngredientGroup({names, missing = false}) {
  const {language} = useLanguage();
  names = names.map(name => ingredientLabel(name, language));
  const label = missing ? (language === 'fil' ? 'Kulang' : 'Missing') : (language === 'fil' ? 'Mayroon ka' : 'You have');
  return <div className="ingredient-comparison">
    <p className="small"><strong>{label}:</strong> {names.length ? names.slice(0, 3).join(', ') : missing ? (language === 'fil' ? 'Tugma ang lahat ng pangalan ng sangkap.' : 'All ingredient names matched.') : (language === 'fil' ? 'Walang tumugmang sangkap.' : 'No ingredients matched.')}</p>
    {names.length > 3 && <details>
      <summary className="small">{language === "fil" ? `Tingnan ang ${names.length - 3} pang ${missing ? "kulang" : "tugmang"} sangkap` : `Show ${names.length - 3} more ${missing ? "missing" : "matched"} ingredients`}</summary>
      <ul className="small muted">{names.slice(3).map(name => <li key={name}>{name}</li>)}</ul>
    </details>}
  </div>;
}

export function RecipeRow({recipe, mode = 'default', extraAction, onSavedChange}) {
  const {language} = useLanguage(); const shown = translatedRecipe(recipe, language).recipe;
  const [quantitiesOpen, setQuantitiesOpen] = useState(false);
  const {normalize} = usePantry();
  const match = recipe.match;
  return <article className="recipe-row">
    <Link to={`/recipes/${recipe.id}`} className="recipe-image-link" tabIndex={-1} aria-hidden="true">
      <RecipePhoto key={recipe.id + recipe.image} className="recipe-photo" image={recipe.image} photo={recipe.photo} sizes="(max-width: 767px) 100vw, 180px" alt="" width="180" height="156" loading="lazy" />
    </Link>
    <div className="recipe-summary">
      <h3><Link to={`/recipes/${recipe.id}`}>{shown.title}</Link></h3>
      <Link className="small muted" to={`/cooks/${recipe.author.id}`}>{language === 'fil' ? 'ni' : 'by'} {recipe.author.displayName}</Link>
      <p className="small">{recipe.ratingCount ? `${recipe.rating.toFixed(1)} (${recipe.ratingCount} ${language === 'fil' ? 'review' : 'reviews'})` : (language === 'fil' ? 'Maunang mag-review' : 'Be the first to review')}</p>
      <p className="small muted">{recipe.time} min · {money(recipe.cost)} {language === 'fil' ? 'bawat recipe' : 'per recipe'} · {recipe.servings} {language === 'fil' ? 'serving' : 'servings'}</p>
      {mode === 'saved' && <SaveButton recipe={recipe} compact onChanged={onSavedChange} />}
      {extraAction}
    </div>
    <div className="recipe-match">
      {match ? <><strong>{match.matchPercentage}%</strong><p className="small">{match.matchedCount} {language === 'fil' ? 'sa' : 'of'} {match.totalIngredients} {language === 'fil' ? 'sangkap ang tumugma' : 'ingredients matched'}</p></> :
        mode === 'saved' ? <><strong className="saved-label">{language === 'fil' ? 'Naka-save' : 'Saved'}</strong><p className="small muted">{language === 'fil' ? 'Nasa mga naka-save mo' : 'In your recipe shelf'}</p></> :
        <><strong>{recipe.ratingCount ? recipe.rating.toFixed(1) : (language === 'fil' ? 'Bago' : 'New')}</strong><p className="small muted">{recipe.trusted ? (language === 'fil' ? 'Pinagkakatiwalaang recipe' : 'Trusted recipe') : (language === 'fil' ? 'Recipe ng komunidad' : 'Community recipe')}</p></>}
      <Link to={`/recipes/${recipe.id}`}>{language === 'fil' ? 'Tingnan ang recipe →' : 'View recipe →'}</Link>
    </div>
    {match && <div className="match-breakdown">
      <IngredientGroup names={match.matched} />
      <IngredientGroup names={match.missing} missing />
      {match.missing.length > 0 && <button type="button" className="text-button small" onClick={() => setQuantitiesOpen(true)}>{language === 'fil' ? 'Suriin ang dami ng kulang' : 'Check missing quantities'}</button>}
      {match.missing.length > 0 && <ShoppingListButton recipe={recipe} missing={match.missing} />}
    </div>}
    {quantitiesOpen && <Modal title={(language === 'fil' ? 'Mga kulang na sangkap para sa ' : 'Missing ingredients for ') + recipe.title} onClose={() => setQuantitiesOpen(false)}>
      <p>{language === 'fil' ? `Para sa ${recipe.servings} serving. Suriin ang kailangan bago mamili.` : `For ${recipe.servings} servings. Check what you need before shopping.`}</p>
      <ul>{match.missing.map(name => {
        const ingredient = recipe.ingredients.find(item => normalize(item.name) === name);
        return <li key={name}>{ingredient?.quantity} {ingredientLabel(name, language)}</li>;
      })}</ul>
      <ShoppingListButton recipe={recipe} missing={match.missing} />
      <Button to={`/recipes/${recipe.id}`}>{language === 'fil' ? 'Buksan ang buong recipe →' : 'Open full recipe →'}</Button>
      <Button variant="secondary" onClick={() => setQuantitiesOpen(false)}>{language === 'fil' ? 'Bumalik sa mga tugma' : 'Back to matches'}</Button>
    </Modal>}
  </article>;
}
