import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuth, usePantry } from '../context/AppContext';
import { RecipePhoto } from './RecipePhoto';
import { money } from '../lib/api';
import { Button, Modal } from './ui';
import { ShoppingListButton } from './ShoppingListButton';
export function SaveButton({recipe, compact = false, onChanged}) {
  const {user, favorites, favoritesLoading, toggleFavorite} = useAuth(); const navigate = useNavigate(); const location = useLocation(); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const saved = favorites.some(r => r.id === recipe.id);
  const toggle = async () => {if (!user) return navigate(`/login?next=${encodeURIComponent(location.pathname)}`); setBusy(true); setError(''); try {await toggleFavorite(recipe); onChanged?.(!saved);} catch (e) {setError(e.message);} finally {setBusy(false);}};
  return <div className="save-control"><Button variant={compact ? 'ghost' : 'secondary'} onClick={toggle} disabled={busy || favoritesLoading} aria-pressed={saved}>{favoritesLoading ? 'Loading saved recipes…' : busy ? 'Saving…' : saved ? compact ? 'Remove from saved' : 'Saved ✓' : 'Save recipe'}</Button>{error && <p className="field-error small" role="alert">{error}</p>}</div>;
}
function IngredientGroup({names, missing = false}) {
  const label = missing ? 'Missing' : 'You have';
  return <div className="ingredient-comparison">
    <p className="small"><strong>{label}:</strong> {names.length ? names.slice(0, 3).join(', ') : missing ? 'All ingredient names matched.' : 'No ingredients matched.'}</p>
    {names.length > 3 && <details>
      <summary className="small">Show {names.length - 3} more {missing ? 'missing' : 'matched'} ingredients</summary>
      <ul className="small muted">{names.slice(3).map(name => <li key={name}>{name}</li>)}</ul>
    </details>}
  </div>;
}

export function RecipeRow({recipe, mode = 'default', extraAction, onSavedChange}) {
  const [quantitiesOpen, setQuantitiesOpen] = useState(false);
  const {normalize} = usePantry();
  const match = recipe.match;
  return <article className="recipe-row">
    <Link to={`/recipes/${recipe.id}`} className="recipe-image-link" tabIndex={-1} aria-hidden="true">
      <RecipePhoto key={recipe.id + recipe.image} className="recipe-photo" image={recipe.image} photo={recipe.photo} sizes="(max-width: 767px) 100vw, 180px" alt="" width="180" height="156" loading="lazy" />
    </Link>
    <div className="recipe-summary">
      <h3><Link to={`/recipes/${recipe.id}`}>{recipe.title}</Link></h3>
      <Link className="small muted" to={`/cooks/${recipe.author.id}`}>by {recipe.author.displayName}</Link>
      <p className="small">{recipe.ratingCount ? `${recipe.rating.toFixed(1)} (${recipe.ratingCount} reviews)` : 'Be the first to review'}</p>
      <p className="small muted">{recipe.time} min · {money(recipe.cost)} per recipe · {recipe.servings} servings</p>
      {mode === 'saved' && <SaveButton recipe={recipe} compact onChanged={onSavedChange} />}
      {extraAction}
    </div>
    <div className="recipe-match">
      {match ? <><strong>{match.matchPercentage}%</strong><p className="small">{match.matchedCount} of {match.totalIngredients} ingredients matched</p></> :
        mode === 'saved' ? <><strong className="saved-label">Saved</strong><p className="small muted">In your recipe shelf</p></> :
        <><strong>{recipe.ratingCount ? recipe.rating.toFixed(1) : 'New'}</strong><p className="small muted">{recipe.trusted ? 'Trusted recipe' : 'Community recipe'}</p></>}
      <Link to={`/recipes/${recipe.id}`}>View recipe →</Link>
    </div>
    {match && <div className="match-breakdown">
      <IngredientGroup names={match.matched} />
      <IngredientGroup names={match.missing} missing />
      {match.missing.length > 0 && <button type="button" className="text-button small" onClick={() => setQuantitiesOpen(true)}>Check missing quantities</button>}
      {match.missing.length > 0 && <ShoppingListButton recipe={recipe} missing={match.missing} />}
    </div>}
    {quantitiesOpen && <Modal title={'Missing ingredients for ' + recipe.title} onClose={() => setQuantitiesOpen(false)}>
      <p>For {recipe.servings} servings. Check what you need before shopping.</p>
      <ul>{match.missing.map(name => {
        const ingredient = recipe.ingredients.find(item => normalize(item.name) === name);
        return <li key={name}>{ingredient?.quantity} {name}</li>;
      })}</ul>
      <ShoppingListButton recipe={recipe} missing={match.missing} />
      <Button to={`/recipes/${recipe.id}`}>Open full recipe →</Button>
      <Button variant="secondary" onClick={() => setQuantitiesOpen(false)}>Back to matches</Button>
    </Modal>}
  </article>;
}
