import {useLanguage} from '../context/LanguageContext';

export function RecipeStory({recipe, authorName, headingLevel = 2, contentLanguage}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  const parts = [
    {title: fil ? 'Mula sa kusina ni ' + authorName : 'From ' + authorName + '’s kitchen', text: recipe.note},
    {title: fil ? 'Bersyong pang-rehiyon' : 'Regional variation', text: recipe.regionalVariation},
    {title: fil ? 'Mungkahi sa paghahain' : 'Serving suggestion', text: recipe.servingSuggestion},
  ].filter(part => typeof part.text === 'string' && part.text.trim());
  if (!parts.length) return null;
  return <section className="recipe-story" aria-label={fil ? "Kuwento ng recipe at mungkahi sa paghahain" : "Recipe story and serving notes"}>
    {parts.map(part => <div key={part.title}><Heading>{part.title}</Heading><p lang={contentLanguage}>{part.text}</p></div>)}
  </section>;
}

