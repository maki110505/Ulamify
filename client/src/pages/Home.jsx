import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { usePantry } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { money } from '../lib/api';
import { RecipePhoto } from '../components/RecipePhoto';
import { Button, ErrorState, Loading, Notice } from '../components/ui';

export default function Home() {
  const [value, setValue] = useState('');
  const {setPantry, addIngredient} = usePantry();
  const navigate = useNavigate();
  const recipes = useResource('/recipes?sort=recent');
  const ingredients = useResource('/ingredients');
  const rows = recipes.data || [];
  const hero = rows.find(recipe => recipe.image) || rows[0];
  const photographed = rows.filter(recipe => recipe.image);
  const featured = [...(photographed.length ? photographed : rows)].sort((a, b) => a.cost - b.cost)[0];
  const journal = rows.filter(recipe => recipe.id !== featured?.id).slice(0, 2);
  function find(event) {
    event.preventDefault();
    if (value.trim()) setPantry(value.split(','));
    navigate('/find');
  }
  return <>
    <section className="hero" aria-labelledby="home-title">
      {hero?.image && <RecipePhoto key={hero.id + hero.image} image={hero.image} photo={hero.photo} description={hero.imageAlt} className="hero-image" alt={hero.title} sizes="100vw" width="1440" height="650" fetchPriority="high" />}
      <div className="hero-shade" />
      <div className="hero-inner">
        <div className="hero-copy"><p className="hero-wordmark">ulamify.</p><p className="eyebrow">Sahog mo, ulam mo.</p>
          <h1 id="home-title">Good food starts<br className="desktop-break" /> with what you have.</h1>
          <p>Find Filipino recipes for the ingredients already in your kitchen.</p>
          <Button to="/find" variant="accent">Find my next ulam →</Button>
        </div>
        {hero && <div className="hero-caption"><p className="eyebrow">From a home kitchen</p>
          <Link to={'/recipes/' + hero.id}>{hero.title} · {hero.author.displayName}</Link></div>}
      </div>
    </section>
    <section className="section home-pantry" aria-labelledby="pantry-title">
      <p className="eyebrow">Open your pantry</p><h2 className="large-heading" id="pantry-title">What’s in your kitchen?</h2>
      <p className="muted">Start with a few ingredients. We’ll help you decide what to cook.</p>
      <form className="home-pantry-form" onSubmit={find}>
        <div className="field"><label htmlFor="home-ingredient">Add an ingredient</label>
          <input id="home-ingredient" aria-describedby="home-ingredient-help" placeholder="Try chicken, garlic, or egg…" value={value} onChange={e => setValue(e.target.value)} maxLength={1000} />
        <p id="home-ingredient-help" className="small muted">Separate ingredients with commas, for example manok, bawang, toyo.</p></div><Button type="submit">Find recipes →</Button>
      </form>
      {ingredients.data?.length > 0 && <div className="popular-ingredients"><span className="small muted">Start with an ingredient</span>
        {ingredients.data.slice(0, 4).map(name => <button className="ingredient-chip" key={name}
          onClick={() => {addIngredient(name); navigate('/find');}}>{name}<span aria-hidden="true">+</span></button>)}
      </div>}
    </section>
    <section className="section home-community" aria-labelledby="community-title">
      <p className="eyebrow">From our home kitchens</p>
      {(recipes.loading || recipes.error || !featured) && <h2 className="large-heading" id="community-title">Recipes worth passing down.</h2>}
      {recipes.loading ? <Loading /> : recipes.error ? <ErrorState error={recipes.error} retry={recipes.reload} />
        : !featured ? <Notice title="The recipe journal is ready for its first dish." action={<Button to="/share">Share a recipe →</Button>} />
        : <div className="editorial-pair">
          <Link className="featured-dish" to={'/recipes/' + featured.id}>
            <RecipePhoto key={featured.id + featured.image} image={featured.image} photo={featured.photo} description={featured.imageAlt} alt={featured.title} sizes="(max-width: 767px) 100vw, 50vw" width="650" height="360" loading="lazy" />
            <h2>{featured.title}</h2><p className="muted">{featured.author.displayName} · {featured.time} min · {money(featured.cost)} / recipe</p>
          </Link>
          <div className="recipe-journal"><h2 className="large-heading" id="community-title">Recipes worth<br />passing down.</h2>
            {journal.map(recipe => <Link className="journal-entry" to={'/recipes/' + recipe.id} key={recipe.id}>
              <h3>{recipe.title}</h3><p className="muted">{recipe.description}</p><p className="small muted">by {recipe.author.displayName}</p>
            </Link>)}
            <Button to="/browse" variant="secondary">Explore community recipes →</Button>
          </div>
        </div>}
    </section>
  </>;
}
