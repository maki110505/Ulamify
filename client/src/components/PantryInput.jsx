import { useEffect, useId, useState } from 'react';
import { useResource } from '../hooks/useResource';
import { usePantry } from '../context/AppContext';
import { Button } from './ui';
export function PantryInput({onAdded, inputRef, placeholder = 'Search ingredients…'}) {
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
    if (name.includes(',')) {onAdded?.('Add one ingredient at a time here.'); return;}
    if (pantry.includes(name)) {onAdded?.(name + ' is already in your pantry.'); return;}
    if (pantry.length >= 50) {onAdded?.('Your pantry has reached the limit of 50 ingredients.'); return;}
    addIngredient(value);
    setValue('');
    onAdded?.(name + ' added to your pantry.');
    inputRef?.current?.focus();
  }
  return <form className="ingredient-input" onSubmit={submit}><label htmlFor={id}>Add an ingredient</label><div className="input-with-button"><input ref={inputRef} aria-describedby={id + "-help"} id={id} value={value} onChange={e => setValue(e.target.value)} placeholder={placeholder} maxLength={100} list={`${id}-suggestions`} autoComplete="off" /><Button type="submit" variant="ghost" className="icon-button" aria-label="Add ingredient" disabled={!value.trim() || pantry.length >= 50}>+</Button></div><datalist id={`${id}-suggestions`}>{suggestions.data?.map(name => <option value={name} key={name} />)}</datalist><p id={id + "-help"} className="small muted">{pantry.length >= 50 ? "50 ingredients added. Remove one to add another." : "Add one ingredient at a time. You can use English or Filipino names."}</p>{suggestions.error && <p className="small muted" role="status">Suggestions couldn’t load. You can type an ingredient. <button type="button" className="text-button" onClick={suggestions.reload}>Retry</button></p>}</form>;
}
