import { useEffect, useId, useState } from 'react';
import { useResource } from '../hooks/useResource';
import { usePantry } from '../context/AppContext';
import { Button } from './ui';
export function PantryInput({onAdded, placeholder = 'Search ingredients…'}) {
  const [value, setValue] = useState('');
  const [query, setQuery] = useState('');
  const {addIngredient, pantry} = usePantry();
  const id = useId();
  useEffect(() => {const timer = setTimeout(() => setQuery(value), 250); return () => clearTimeout(timer);}, [value]);
  const suggestions = useResource(`/ingredients?q=${encodeURIComponent(query.slice(0, 100))}`);
  function submit(event) {event.preventDefault(); if (!value.trim()) return; addIngredient(value); setValue(''); onAdded?.();}
  return <form className="ingredient-input" onSubmit={submit}><label htmlFor={id}>Add an ingredient</label><div className="input-with-button"><input id={id} value={value} onChange={e => setValue(e.target.value)} placeholder={placeholder} maxLength={100} list={`${id}-suggestions`} autoComplete="off" /><Button type="submit" variant="ghost" className="icon-button" aria-label="Add ingredient" disabled={!value.trim() || pantry.length >= 50}>+</Button></div><datalist id={`${id}-suggestions`}>{suggestions.data?.map(name => <option value={name} key={name} />)}</datalist>{suggestions.error && <p className="small muted" role="status">Suggestions couldn’t load. You can type an ingredient. <button type="button" className="text-button" onClick={suggestions.reload}>Retry</button></p>}</form>;
}
