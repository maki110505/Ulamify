import {translatedRecipe} from '../lib/recipeTranslation';
import { Link } from 'react-router-dom';
import {useText} from '../context/LanguageContext';
import {interfaceWords} from '../lib/interfaceWords';
import { useResource } from '../hooks/useResource';
import { money } from '../lib/api';
import { RecipePhoto } from '../components/RecipePhoto';
import { Button, ErrorState, Loading, Notice } from '../components/ui';
import {ScheduleMealButton} from '../context/MealPlannerContext';

export default function Home() {
  const {language, t} = useText(); const w = interfaceWords[language];
  const recipes = useResource('/recipe-summaries?sort=recent&pageSize=8&language=' + language);
  const rows = (recipes.data?.items || []).map(recipe => {const view = translatedRecipe(recipe, language); return {...view.recipe, contentLanguage: view.translated ? language : recipe.originalLanguage || ""};});
  const hero = rows.find(recipe => recipe.image) || rows[0];
  const photographed = rows.filter(recipe => recipe.image);
  const featured = [...(photographed.length ? photographed : rows)].sort((a, b) => a.cost - b.cost)[0];
  const journal = rows.filter(recipe => recipe.id !== featured?.id).slice(0, 2);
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
    <section className="section home-intro" aria-labelledby="about-ulamify-title">
      <div className="home-intro-heading"><p className="eyebrow">{w.introEyebrow}</p>
        <h2 className="large-heading" id="about-ulamify-title">{w.introTitle}</h2>
      </div>
      <div className="home-intro-copy"><p>{w.introLead}</p><p>{w.introStory}</p></div>
    </section>
    <section className="section home-community" aria-labelledby="community-title">
      <p className="eyebrow">{w.homeCommunity}</p>
      {(recipes.loading || recipes.error || !featured) && <h2 className="large-heading" id="community-title">{w.homeWorth}</h2>}
      {recipes.loading ? <Loading /> : recipes.error ? <ErrorState error={recipes.error} retry={recipes.reload} />
        : !featured ? <Notice title={t("The recipe journal is ready for its first dish.")} action={<Button to="/share">{t('Share a recipe →')}</Button>} />
        : <div className="editorial-pair">
          <div><Link className="featured-dish" to={'/recipes/' + featured.id}>
            <RecipePhoto lang={featured.imageAlt ? featured.originalLanguage || "" : featured.contentLanguage} key={featured.id + featured.image} image={featured.image} photo={featured.photo} description={featured.imageAlt} alt={featured.title} sizes="(max-width: 767px) 100vw, 50vw" width="650" height="360" loading="lazy" />
            <h2 lang={featured.contentLanguage}>{featured.title}</h2><p className="muted">{featured.author.displayName} · {featured.time} min · {money(featured.cost, language)} {t("per recipe")}</p>
          </Link><ScheduleMealButton recipe={featured} /></div>
          <div className="recipe-journal"><h2 className="large-heading" id="community-title">{w.homeWorth}</h2>
            {journal.map(recipe => <div key={recipe.id}><Link className="journal-entry" to={'/recipes/' + recipe.id}>
              <h3 lang={recipe.contentLanguage}>{recipe.title}</h3><p className="muted" lang={recipe.contentLanguage}>{recipe.description}</p><p className="small muted">{t('by')} {recipe.author.displayName}</p>
            </Link><ScheduleMealButton recipe={recipe} /></div>)}
            <Button to="/browse" variant="secondary">{w.homeExplore}</Button>
          </div>
        </div>}
    </section>
  </>;
}
