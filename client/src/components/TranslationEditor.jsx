import {Button, InputField} from './ui';
import {useLanguage} from '../context/LanguageContext';

export function TranslationEditor({value, originalLanguage, steps, onChange, onOriginalChange}) {
  const {language} = useLanguage();
  const t = (en, fil) => language === 'fil' ? fil : en;
  const update = (key, next) => onChange({...value, [key]: next});
  const other = originalLanguage === 'en' ? 'fil' : 'en';
  function begin() {onChange({language: other, title: '', description: '', note: '', regionalVariation: '', servingSuggestion: '', steps: steps.map(() => ({title: '', text: ''}))});}
  return <section className="translation-editor"><h2>{t("04 / Recipe translation (optional)", "04 / Salin ng recipe (opsyonal)")}</h2>
    <p className="muted">{t("Write your own translation. The original recipe remains available. Review it again whenever you change the original.", "Isulat ang sarili mong salin. Mananatiling available ang orihinal na recipe. Suriin muli ang salin kapag binago ang orihinal.")}</p>
    <label className="field">{t("Original recipe language", "Wika ng orihinal na recipe")}<select value={originalLanguage} disabled={Boolean(value)} onChange={event => onOriginalChange(event.target.value)}><option value="en">English</option><option value="fil">Filipino</option></select></label>
    {value && <p className="small muted">{t("To change the original language, remove this translation first.", "Upang baguhin ang orihinal na wika, alisin muna ang salin na ito.")}</p>}
    {!value ? <Button variant="secondary" onClick={begin}>{language === 'fil' ? `Magdagdag ng salin sa ${other === 'fil' ? 'Filipino' : 'Ingles'}` : `Add ${other === 'fil' ? 'Filipino' : 'English'} translation`}</Button> : <>
      {value.needsReview && <p role="status">{t("The original changed. Review and update this translation.", "Binago ang orihinal. Suriin at baguhin ang salin na ito.")}</p>}
      <InputField label={t("Translated recipe name", "Isinaling pangalan ng recipe")} name="translation.title" value={value.title} required maxLength={100} onChange={event => update('title', event.target.value)} />
      <InputField label={t("Translated story", "Isinaling kuwento")} name="translation.description" value={value.description} multiline required maxLength={1000} onChange={event => update('description', event.target.value)} />
      {steps.map((step, index) => <fieldset key={index}><legend>{t('Translation of step', 'Salin ng hakbang')} {index + 1}</legend><p className="small muted">{step.title}</p><InputField label={t("Translated step title", "Isinaling pamagat ng hakbang")} name={`translation.steps.${index}.title`} value={value.steps[index]?.title || ''} required maxLength={100} onChange={event => update('steps', steps.map((_, i) => i === index ? {...(value.steps[i] || {}), title: event.target.value} : value.steps[i] || {title: '', text: ''}))} /><InputField label={t("Translated instructions", "Isinaling tagubilin")} name={`translation.steps.${index}.text`} value={value.steps[index]?.text || ''} multiline required maxLength={2000} onChange={event => update('steps', steps.map((_, i) => i === index ? {...(value.steps[i] || {}), text: event.target.value} : value.steps[i] || {title: '', text: ''}))} /></fieldset>)}
      {[['note', 'Translated kitchen note'], ['regionalVariation', 'Translated regional variation'], ['servingSuggestion', 'Translated serving suggestion']].map(([key, label]) => <InputField key={key} label={label} name={'translation.' + key} value={value[key] || ''} multiline maxLength={500} onChange={event => update(key, event.target.value)} />)}
      <Button variant="ghost" onClick={() => onChange(null)}>{t("Remove translation", "Alisin ang salin")}</Button>
    </>}
  </section>;
}
