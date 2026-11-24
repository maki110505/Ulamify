import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useResource } from '../hooks/useResource';
import { Button, ErrorState, Loading, Notice } from '../components/ui';
import { CookingTimer } from '../components/CookingTimer';
import {useLanguage} from '../context/LanguageContext';
import {cookingWords} from '../lib/cookingLanguage';
import {translatedRecipe} from '../lib/recipeTranslation';
import {ingredientLabel} from '../lib/ingredientLabels';

function initialTextSize() {
  try {const value = Number(localStorage.getItem('ulamify.cooking.text')); return [0, 1, 2].includes(value) ? value : 0;} catch {return 0;}
}
function IngredientList({items}) {
  const {language} = useLanguage();
  return <ul className="cooking-ingredients">{items.map((item, index) => <li key={index}><span>{ingredientLabel(item.name, language)}</span><strong>{item.quantity}</strong></li>)}</ul>;
}
function CookingCompanion({recipe: original}) {
  const {language} = useLanguage(); const w = cookingWords[language];
  const [showOriginal, setShowOriginal] = useState(false);
  const translationView = translatedRecipe(original, language);
  const view = showOriginal ? {recipe: original, translated: false} : translationView; const recipe = view.recipe; const contentLanguage = view.translated ? language : original.originalLanguage || undefined;
  const [index, setIndex] = useState(0);
  const [size, setSize] = useState(initialTextSize);
  const heading = useRef(null);
  const moveFocus = useRef(false);
  useEffect(() => {if (moveFocus.current) {heading.current?.focus(); moveFocus.current = false;}}, [index]);
  useEffect(() => {try {localStorage.setItem('ulamify.cooking.text', String(size));} catch {/* Text controls still work without storage. */}}, [size]);
  const step = recipe.steps[index];
  const selected = (step.ingredients || []).flatMap(item => recipe.ingredients[item.index] ? [{...recipe.ingredients[item.index], quantity: item.quantity || recipe.ingredients[item.index].quantity}] : []);
  function navigateStep(next) {moveFocus.current = true; setIndex(next);}
  return <section className={`cooking-mode cooking-size-${size}`} lang={language}>
    <Link to={`/recipes/${recipe.id}`}>{w.back}</Link>
    <header className="cooking-heading">{language !== (original.originalLanguage || "en") && <p className="small muted">{showOriginal ? (language === "fil" ? "Ipinapakita ang orihinal na recipe." : "Showing the original recipe.") : view.translated ? (language === "fil" ? "Salin ng may-akda · Orihinal: Ingles" : "Author’s translation · Original: Filipino") : (language === "fil" ? "Ipinapakita ang orihinal; walang napapanahong salin." : "Showing the original; no current translation is available.")}</p>}<p className="eyebrow">{w.heading}</p><h1 lang={contentLanguage}>{recipe.title}</h1><p className="muted">{recipe.servings} {w.servings} · {recipe.time} {w.minutes}</p></header>
    {translationView.translated && <Button variant="secondary" onClick={() => setShowOriginal(value => !value)}>{showOriginal ? (language === "fil" ? "Tingnan ang salin" : "Show translation") : (language === "fil" ? "Tingnan ang orihinal" : "Show original")}</Button>}
    <div className="cooking-toolbar" role="group" aria-label={w.textGroup}><span>{w.text}</span><Button variant="secondary" onClick={() => setSize(value => value - 1)} disabled={size === 0}>{w.smaller}</Button><Button variant="secondary" onClick={() => setSize(value => value + 1)} disabled={size === 2}>{w.larger}</Button></div>
    <p id="cooking-step-count" className="eyebrow">{w.step} {index + 1} {w.of} {recipe.steps.length}</p>
    <progress value={index + 1} max={recipe.steps.length} aria-label={w.progress} />
    <div className="cooking-workspace"><div>
      <div className="cooking-step"><h2 lang={contentLanguage} ref={heading} tabIndex={-1} aria-describedby="cooking-step-count step-instructions">{step.title}</h2><p lang={contentLanguage} id="step-instructions">{step.text}</p></div>
      <section className="cooking-context" aria-labelledby="step-ingredients-heading"><h3 id="step-ingredients-heading">{selected.length ? w.forStep : w.allForRecipe}</h3>{!selected.length && <p className="small muted">{w.noLinks}</p>}<IngredientList items={selected.length ? selected : recipe.ingredients} /></section>
      <nav className="cooking-controls" aria-label={w.nav}><Button variant="secondary" disabled={index === 0} onClick={() => navigateStep(index - 1)}>{w.previous}</Button>{index < recipe.steps.length - 1 ? <Button onClick={() => navigateStep(index + 1)}>{w.next}</Button> : <Button to={`/recipes/${recipe.id}`}>{w.done}</Button>}</nav>
    </div><aside className="cooking-reference">
      <details><summary>{w.all} ({recipe.ingredients.length})</summary><IngredientList items={recipe.ingredients} /></details>
      <CookingTimer />
    </aside></div>
    <p className="small muted">{w.hygiene}</p>
  </section>;
}
export default function Cooking() {
  const {id} = useParams(); const result = useResource(`/recipes/${encodeURIComponent(id)}`);
  if (result.loading) return <div className="section"><Loading /></div>;
  if (result.error) return <div className="section"><ErrorState error={result.error} retry={result.reload} /></div>;
  if (!result.data.steps?.length) return <div className="section"><Notice title="No cooking steps yet." action={<Button to={`/recipes/${id}`}>Back to recipe</Button>}>The author hasn’t added instructions yet.</Notice></div>;
  return <CookingCompanion key={id} recipe={result.data} />;
}
