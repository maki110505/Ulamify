import {translateUi} from '../lib/messages';
import {Button, InputField} from './ui';
import {useText} from '../context/LanguageContext';

export function TranslationEditor({value, originalLanguage, steps, onChange, onOriginalChange}) {
  const {language, t: tx} = useText();
  const update = (key, next) => onChange({...value, [key]: next});
  const other = originalLanguage === 'en' ? 'fil' : 'en';
  function begin() {onChange({language: other, title: '', description: '', note: '', regionalVariation: '', servingSuggestion: '', steps: steps.map(() => ({title: '', text: ''}))});}
  return <section className="translation-editor"><h2>{translateUi("04 / Recipe translation (optional)", language)}</h2>
    <p className="muted">{translateUi("Write your own translation. The original recipe remains available. Review it again whenever you change the original.", language)}</p>
    <label className="field">{translateUi("Original recipe language", language)}<select value={originalLanguage} disabled={Boolean(value)} onChange={event => onOriginalChange(event.target.value)}><option value="en" lang="en">English</option><option value="fil" lang="fil">Filipino</option></select></label>
    {value && <p className="small muted">{translateUi("To change the original language, remove this translation first.", language)}</p>}
    {!value ? <Button variant="secondary" onClick={begin}>{tx(other === "fil" ? "Add Filipino translation" : "Add English translation")}</Button> : <>
      {value.needsReview && <p role="status">{translateUi("The original changed. Review and update this translation.", language)}</p>}
      <InputField label={translateUi("Translated recipe name", language)} lang={value.language} name="translation.title" value={value.title} required maxLength={100} onChange={event => update('title', event.target.value)} />
      <InputField label={translateUi("Translated story", language)} lang={value.language} name="translation.description" value={value.description} multiline required maxLength={1000} onChange={event => update('description', event.target.value)} />
      {steps.map((step, index) => <fieldset key={index}><legend>{translateUi("Translation of step", language)} {index + 1}</legend><p className="small muted" lang={originalLanguage}>{step.title}</p><InputField label={translateUi("Translated step title", language)} lang={value.language} name={`translation.steps.${index}.title`} value={value.steps[index]?.title || ''} required maxLength={100} onChange={event => update('steps', steps.map((_, i) => i === index ? {...(value.steps[i] || {}), title: event.target.value} : value.steps[i] || {title: '', text: ''}))} /><InputField label={translateUi("Translated instructions", language)} lang={value.language} name={`translation.steps.${index}.text`} value={value.steps[index]?.text || ''} multiline required maxLength={2000} onChange={event => update('steps', steps.map((_, i) => i === index ? {...(value.steps[i] || {}), text: event.target.value} : value.steps[i] || {title: '', text: ''}))} /></fieldset>)}
      {[['note', 'Translated kitchen note'], ['regionalVariation', 'Translated regional variation'], ['servingSuggestion', 'Translated serving suggestion']].map(([key, label]) => <InputField key={key} label={tx(label)} name={'translation.' + key} value={value[key] || ''} multiline maxLength={500} onChange={event => update(key, event.target.value)} />)}
      <Button variant="ghost" onClick={() => onChange(null)}>{translateUi("Remove translation", language)}</Button>
    </>}
  </section>;
}
