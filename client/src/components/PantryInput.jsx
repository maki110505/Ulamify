import {translateUi} from '../lib/messages';
import {ingredientLabel} from '../lib/ingredientLabels';
import { useEffect, useId, useState } from 'react';
import {useLanguage} from '../context/LanguageContext';
import {interfaceWords} from '../lib/interfaceWords';
import { useResource } from '../hooks/useResource';
import { usePantry } from '../context/AppContext';
import { Button } from './ui';
export function PantryInput({onAdded, inputRef, placeholder}) {
  const {language} = useLanguage(); const w = interfaceWords[language];
  const [value, setValue] = useState('');
  const [query, setQuery] = useState('');
  const {addIngredient, pantry, normalize} = usePantry();
  const id = useId();
  useEffect(() => {const timer = setTimeout(() => setQuery(value), 250); return () => clearTimeout(timer);}, [value]);
  const suggestions = useResource(`/ingredients?q=${encodeURIComponent(query.slice(0, 100))}`);
  function submit(event) {
    event.preventDefault();
    const name = normalize(value);
    if (!name) return;
    if (name.includes(',')) {onAdded?.({kind: "oneAtTime"}); return;}
    if (pantry.includes(name)) {onAdded?.({kind: "already", name}); return;}
    if (pantry.length >= 50) {onAdded?.({kind: "limit"}); return;}
    addIngredient(value);
    setValue('');
    onAdded?.({kind: "added", name});
    inputRef?.current?.focus();
  }
  return <form className="ingredient-input" onSubmit={submit}><label htmlFor={id}>{w.addIngredient}</label><div className="input-with-button"><input ref={inputRef} aria-describedby={id + "-help"} id={id} value={value} onChange={e => setValue(e.target.value)} placeholder={placeholder || w.searchIngredient} maxLength={100} list={`${id}-suggestions`} autoComplete="off" /><Button type="submit" variant="ghost" className="icon-button" aria-label={translateUi("Add ingredient", language)} disabled={!value.trim() || pantry.length >= 50}>+</Button></div><datalist id={`${id}-suggestions`}>{suggestions.data?.map(name => <option value={name} label={ingredientLabel(name, language)} key={name} />)}</datalist><p id={id + "-help"} className="small muted">{pantry.length >= 50 ? w.inputLimit : w.inputHelp}</p>{suggestions.error && <p className="small muted" role="status">{w.suggestError} <button type="button" className="text-button" onClick={suggestions.reload}>{w.retry}</button></p>}</form>;
}
