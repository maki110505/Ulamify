import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useResource } from '../hooks/useResource';
import { Button, ErrorState, Loading, Notice } from '../components/ui';
import { CookingTimer } from '../components/CookingTimer';

function initialTextSize() {
  try {const value = Number(localStorage.getItem('ulamify.cooking.text')); return [0, 1, 2].includes(value) ? value : 0;} catch {return 0;}
}
function IngredientList({items}) {
  return <ul className="cooking-ingredients">{items.map((item, index) => <li key={index}><span>{item.name}</span><strong>{item.quantity}</strong></li>)}</ul>;
}
function CookingCompanion({recipe}) {
  const [index, setIndex] = useState(0);
  const [size, setSize] = useState(initialTextSize);
  const heading = useRef(null);
  const moveFocus = useRef(false);
  useEffect(() => {if (moveFocus.current) {heading.current?.focus(); moveFocus.current = false;}}, [index]);
  useEffect(() => {try {localStorage.setItem('ulamify.cooking.text', String(size));} catch {/* Text controls still work without storage. */}}, [size]);
  const step = recipe.steps[index];
  const selected = (step.ingredients || []).flatMap(item => recipe.ingredients[item.index] ? [{...recipe.ingredients[item.index], quantity: item.quantity || recipe.ingredients[item.index].quantity}] : []);
  function navigateStep(next) {moveFocus.current = true; setIndex(next);}
  return <section className={`cooking-mode cooking-size-${size}`}>
    <Link to={`/recipes/${recipe.id}`}>← Back to recipe</Link>
    <header className="cooking-heading"><p className="eyebrow">Cooking with Ulamify</p><h1>{recipe.title}</h1><p className="muted">{recipe.servings} servings · {recipe.time} minutes</p></header>
    <div className="cooking-toolbar" role="group" aria-label="Cooking text size"><span>Instruction text</span><Button variant="secondary" onClick={() => setSize(value => value - 1)} disabled={size === 0}>Smaller text</Button><Button variant="secondary" onClick={() => setSize(value => value + 1)} disabled={size === 2}>Larger text</Button></div>
    <p id="cooking-step-count" className="eyebrow">Step {index + 1} of {recipe.steps.length}</p>
    <progress value={index + 1} max={recipe.steps.length} aria-label="Cooking progress" />
    <div className="cooking-workspace"><div>
      <div className="cooking-step"><h2 ref={heading} tabIndex={-1} aria-describedby="cooking-step-count step-instructions">{step.title}</h2><p id="step-instructions">{step.text}</p></div>
      <section className="cooking-context" aria-labelledby="step-ingredients-heading"><h3 id="step-ingredients-heading">{selected.length ? 'For this step' : 'Ingredients for this recipe'}</h3>{!selected.length && <p className="small muted">The author hasn’t linked ingredients to this step. Here’s the full list.</p>}<IngredientList items={selected.length ? selected : recipe.ingredients} /></section>
      <nav className="cooking-controls" aria-label="Cooking steps"><Button variant="secondary" disabled={index === 0} onClick={() => navigateStep(index - 1)}>Previous step</Button>{index < recipe.steps.length - 1 ? <Button onClick={() => navigateStep(index + 1)}>Next step →</Button> : <Button to={`/recipes/${recipe.id}`}>Done — back to recipe ✓</Button>}</nav>
    </div><aside className="cooking-reference">
      <details><summary>All ingredients ({recipe.ingredients.length})</summary><IngredientList items={recipe.ingredients} /></details>
      <CookingTimer />
    </aside></div>
    <p className="small muted">Keep your hands clean when returning to your device.</p>
  </section>;
}
export default function Cooking() {
  const {id} = useParams(); const result = useResource(`/recipes/${encodeURIComponent(id)}`);
  if (result.loading) return <div className="section"><Loading /></div>;
  if (result.error) return <div className="section"><ErrorState error={result.error} retry={result.reload} /></div>;
  if (!result.data.steps?.length) return <div className="section"><Notice title="No cooking steps yet." action={<Button to={`/recipes/${id}`}>Back to recipe</Button>}>The author hasn’t added instructions yet.</Notice></div>;
  return <CookingCompanion key={id} recipe={result.data} />;
}
