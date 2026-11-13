import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useResource } from '../hooks/useResource';
import { Button, ErrorState, Loading } from '../components/ui';
import { imageUrl } from '../lib/api';
export default function Cooking() {
  const {id} = useParams(); const result = useResource(`/recipes/${encodeURIComponent(id)}`); const [index, setIndex] = useState(0);
  useEffect(() => {setIndex(0);}, [id]);
  if (result.loading) return <div className="section"><Loading /></div>;
  if (result.error) return <div className="section"><ErrorState error={result.error} retry={result.reload} /></div>;
  const recipe = result.data; const step = recipe.steps[index];
  return <section className="cooking-mode"><Link to={`/recipes/${id}`}>← Back to recipe</Link><h1>{recipe.title}</h1><p className="eyebrow" aria-live="polite">Step {String(index + 1).padStart(2, '0')} of {String(recipe.steps.length).padStart(2, '0')}</p><progress value={index + 1} max={recipe.steps.length} aria-label="Cooking progress" /><img src={imageUrl(recipe.image)} alt={recipe.title} width="342" height="190" /><div className="cooking-step" key={index}><h2>{step.title}</h2><p>{step.text}</p></div><p className="eyebrow">You’ll need</p><p>{recipe.ingredients.map(i => i.name).join(' · ')}</p><div className="cooking-controls">{index > 0 && <Button variant="secondary" onClick={() => setIndex(i => i - 1)}>Previous step</Button>}{index < recipe.steps.length - 1 ? <Button onClick={() => setIndex(i => i + 1)}>Next step →</Button> : <Button to={`/recipes/${id}`}>Done — back to recipe ✓</Button>}</div><p className="small muted">Keep your hands clean when returning to your device.</p></section>;
}
