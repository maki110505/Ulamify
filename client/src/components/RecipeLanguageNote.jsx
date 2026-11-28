import {useText} from '../context/LanguageContext';

export function RecipeLanguageNote({original, translated, showOriginal = false}) {
  const {language, t} = useText();
  const source = original.originalLanguage;
  const sourceName = source === 'fil' ? t('Filipino') : source === 'en' ? t('English') : '';
  return <div className="small muted recipe-language-note" lang={language}>
    <p>{translated ? t('Author’s translation · Original: {language}', {language: sourceName}) : sourceName ? t('Original recipe · {language}', {language: sourceName}) : t('Original language not specified.')}</p>
    {!translated && showOriginal ? <p>{t('Showing the original recipe.')}</p> : !translated && language !== source && <p>{t('Showing the original; no current translation is available.')}</p>}
    {!translated && original.translation?.language === language && original.translation.needsReview && <p>{t('The translation needs review after changes to the original.')}</p>}
  </div>;
}
