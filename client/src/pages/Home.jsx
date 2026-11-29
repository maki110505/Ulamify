import {translatedRecipe} from '../lib/recipeTranslation';
import {ingredientLabel} from '../lib/ingredientLabels';
import { Link, useNavigate } from 'react-router-dom';
import {useText} from '../context/LanguageContext';
import {interfaceWords} from '../lib/interfaceWords';
import { useState } from 'react';
import { usePantry } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { money } from '../lib/api';
import { RecipePhoto } from '../components/RecipePhoto';
import { Button, ErrorState, Loading, Notice } from '../components/ui';

export default function Home() {
  const {language, t} = useText(); const w = interfaceWords[language];
  const [value, setValue] = useState('');
  const {setPantry, addIngredient} = usePantry();
  const navigate = useNavigate();
  const recipes = useResource('/recipe-summaries?sort=recent&pageSize=8&language=' + language);
  const ingredients = useResource('/ingredients');
  const rows = (recipes.data?.items || []).map(recipe => {const view = translatedRecipe(recipe, language); return {...view.recipe, contentLanguage: view.translated ? language : recipe.originalLanguage || ""};});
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
      {hero?.image && <RecipePhoto lang={hero.imageAlt ? hero.originalLanguage || "" : hero.contentLanguage} key={hero.id + hero.image} image={hero.image} photo={hero.photo} description={hero.imageAlt} className="hero-image" alt={hero.title} sizes="100vw" width="1440" height="650" fetchPriority="high" />}
      <div className="hero-shade" />
      <div className="hero-inner">
        <div className="hero-copy"><p className="hero-wordmark">ulamify.</p><p className="eyebrow" lang="fil">Sahog mo, ulam mo.</p>
          <h1 id="home-title" lang={language}>{w.homeHeadline}</h1>
          <p>{w.homeHelp}</p>
          <Button to="/find" variant="accent">{w.homeAction}</Button>
        </div>
        {hero && <div className="hero-caption"><p className="eyebrow">{w.homeFrom}</p>
          <Link lang={hero.contentLanguage} to={'/recipes/' + hero.id}>{hero.title} · {hero.author.displayName}</Link></div>}
      </div>
    </section>
    <section className="section home-pantry" aria-labelledby="pantry-title">
      <p className="eyebrow">{w.openPantry}</p><h2 className="large-heading" id="pantry-title">{w.kitchen}</h2>
      <p className="muted">{w.kitchenHelp}</p>
      <form className="home-pantry-form" onSubmit={find}>
        <div className="field"><label htmlFor="home-ingredient">{w.addIngredient}</label>
          <input id="home-ingredient" aria-describedby="home-ingredient-help" placeholder={t("Try chicken, garlic, or egg…")} value={value} onChange={e => setValue(e.target.value)} maxLength={1000} />
        <p id="home-ingredient-help" className="small muted">{w.separated}</p></div><Button type="submit">{w.findRecipes}</Button>
      </form>
      {ingredients.data?.length > 0 && <div className="popular-ingredients"><span className="small muted">{w.startIngredient}</span>
        {ingredients.data.slice(0, 4).map(name => <button className="ingredient-chip" key={name}
          onClick={() => {addIngredient(name); navigate('/find');}}>{ingredientLabel(name, language)}<span aria-hidden="true">+</span></button>)}
      </div>}
    </section>
    <section className="section home-community" aria-labelledby="community-title">
      <p className="eyebrow">{w.homeCommunity}</p>
      {(recipes.loading || recipes.error || !featured) && <h2 className="large-heading" id="community-title">{w.homeWorth}</h2>}
      {recipes.loading ? <Loading /> : recipes.error ? <ErrorState error={recipes.error} retry={recipes.reload} />
        : !featured ? <Notice title={t("The recipe journal is ready for its first dish.")} action={<Button to="/share">{t('Share a recipe →')}</Button>} />
        : <div className="editorial-pair">
          <Link className="featured-dish" to={'/recipes/' + featured.id}>
            <RecipePhoto lang={featured.imageAlt ? featured.originalLanguage || "" : featured.contentLanguage} key={featured.id + featured.image} image={featured.image} photo={featured.photo} description={featured.imageAlt} alt={featured.title} sizes="(max-width: 767px) 100vw, 50vw" width="650" height="360" loading="lazy" />
            <h2 lang={featured.contentLanguage}>{featured.title}</h2><p className="muted">{featured.author.displayName} · {featured.time} min · {money(featured.cost, language)} {t("per recipe")}</p>
          </Link>
          <div className="recipe-journal"><h2 className="large-heading" id="community-title">{w.homeWorth}</h2>
            {journal.map(recipe => <Link className="journal-entry" to={'/recipes/' + recipe.id} key={recipe.id}>
              <h3 lang={recipe.contentLanguage}>{recipe.title}</h3><p className="muted" lang={recipe.contentLanguage}>{recipe.description}</p><p className="small muted">{t('by')} {recipe.author.displayName}</p>
            </Link>)}
            <Button to="/browse" variant="secondary">{w.homeExplore}</Button>
          </div>
        </div>}
    </section>
  </>;
}
