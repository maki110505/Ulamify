import {translateUi} from '../lib/messages';
import {useLanguage} from '../context/LanguageContext';

export function RecipeStory({recipe, authorName, headingLevel = 2, contentLanguage}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  const parts = [
    {title: translateUi("From {name}’s kitchen", language, {name: authorName}), text: recipe.note},
    {title: translateUi("Regional variation", language), text: recipe.regionalVariation},
    {title: translateUi("Serving suggestion", language), text: recipe.servingSuggestion},
  ].filter(part => typeof part.text === 'string' && part.text.trim());
  if (!parts.length) return null;
  return <section className="recipe-story" aria-label={translateUi("Recipe story and serving notes", language)}>
    {parts.map(part => <div key={part.title}><Heading>{part.title}</Heading><p lang={contentLanguage}>{part.text}</p></div>)}
  </section>;
}

