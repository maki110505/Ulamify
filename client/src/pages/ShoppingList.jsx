import {useEffect, useRef, useState} from 'react';
import {usePantry} from '../context/AppContext';
import {readShoppingList, updateShoppingList, shoppingChanged, groupShoppingItems, shoppingText} from '../lib/shoppingList';
import {Button, FormError, InputField, Modal, Notice} from '../components/ui';

export default function ShoppingList() {
  const {normalize} = usePantry();
  const [list, setList] = useState(readShoppingList);
  const [editing, setEditing] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');
  const [manualCopy, setManualCopy] = useState(false);
  const heading = useRef(null);
  const text = useRef(null);
  useEffect(() => {
    const refresh = () => setList(readShoppingList());
    window.addEventListener('storage', refresh);
    window.addEventListener(shoppingChanged, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(shoppingChanged, refresh);
    };
  }, []);
  async function change(update, success, moveFocus = false) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setList(await updateShoppingList(update));
      setMessage(success);
      setEditing(null);
      setClearing(false);
      if (moveFocus) heading.current?.focus();
    } catch (err) {setList(readShoppingList()); setError(err);}
    finally {setBusy(false);}
  }
  function save(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (!values.name.trim() || !values.quantity.trim()) {setError(new Error('Enter an ingredient and quantity.')); return;}
    change(items => {
      if (!items.some(item => item.id === editing.id)) throw new Error('This item was removed in another tab.');
      return items.map(item => item.id === editing.id ? {...item, name: values.name.trim(), quantity: values.quantity.trim()} : item);
    }, 'Shopping item updated.');
  }
  async function copy() {
    setError(null);
    try {
      await navigator.clipboard.writeText(shoppingText(list.items, normalize));
      setMessage('Shopping list copied.');
      setManualCopy(false);
    } catch {
      setMessage('Copy is unavailable. Select the text below and copy it with your browser.');
      setManualCopy(true);
    }
  }
  const groups = groupShoppingItems(list.items, normalize);
  return <div className="section shopping-page">
    <header className="page-heading">
      <p className="eyebrow">For your next shopping trip</p>
      <h1 ref={heading} tabIndex={-1}>Your shopping list</h1>
      <p className="muted">Saved in this browser on this device. Everyone using this browser can access this list.</p>
    </header>
    {list.warning && <p role="alert" className="field-error">{list.warning}</p>}
    <p className="small muted">{list.items.filter(item => !item.bought).length} of {list.items.length} items left to buy</p>
    <p className="small">Quantities stay separate for each recipe and its serving count.</p>
    <div className="row-actions no-print">
      <Button to="/find" variant="secondary">Find more recipes</Button>
      {list.items.length > 0 && <>
        <Button onClick={copy}>Copy list</Button>
        <Button variant="secondary" onClick={() => window.print()}>Print list</Button>
        <Button variant="ghost" disabled={busy} onClick={() => {setError(null); setClearing(true);}}>Clear list</Button>
      </>}
    </div>
    <p role="status" aria-atomic="true" className="small no-print">{message}</p>
    {!editing && !clearing && <FormError error={error} />}
    {manualCopy && <section className="stack-form no-print" aria-label="Manual copy">
      <label htmlFor="shopping-copy">Shopping list text</label>
      <textarea id="shopping-copy" ref={text} value={shoppingText(list.items, normalize)} readOnly rows={12} />
      <Button variant="secondary" onClick={() => {text.current?.focus(); text.current?.select();}}>Select list text</Button>
    </section>}
    {groups.length ? <div className="shopping-groups">{groups.map(group => <section key={group.name} className="shopping-group">
      <h2>{group.name}</h2>
      <ul>{group.items.map(item => <li key={item.id} className="shopping-item">
        <label className="shopping-check no-print">
          <input type="checkbox" checked={item.bought} disabled={busy} onChange={event => {
            const bought = event.target.checked;
            setList(current => ({...current, items: current.items.map(row => row.id === item.id ? {...row, bought} : row)}));
            change(items => items.map(row => row.id === item.id ? {...row, bought} : row), bought ? 'Item marked as bought.' : 'Item marked as still needed.');
          }} />
          <span className="sr-only">Bought {item.quantity} {item.name} for {item.recipeTitle}</span>
        </label>
        <div className={item.bought ? 'shopping-description is-bought' : 'shopping-description'}>
          <p><span className="shopping-print-state" aria-hidden="true">{item.bought ? '[x] ' : '[ ] '}</span>{item.quantity} {item.name}</p>
          <p className="small muted">{item.recipeTitle} · {item.servings} servings</p>
        </div>
        <div className="row-actions no-print">
          <Button variant="ghost" disabled={busy} onClick={() => {setEditing(item); setError(null);}}>Edit<span className="sr-only"> {item.name} for {item.recipeTitle}</span></Button>
          <Button variant="ghost" disabled={busy} onClick={() => change(items => items.filter(row => row.id !== item.id), 'Shopping item removed.', true)}>Remove<span className="sr-only"> {item.name} for {item.recipeTitle}</span></Button>
        </div>
      </li>)}</ul>
    </section>)}</div> : <Notice title="Your shopping list is ready.">Choose missing ingredients from a recipe to start your list.</Notice>}
    {editing && <Modal title="Edit shopping item" onClose={() => {if (!busy) setEditing(null);}}>
      <form className="stack-form" onSubmit={save}>
        <p>{editing.recipeTitle} · {editing.servings} servings</p>
        <InputField label="Ingredient" name="name" defaultValue={editing.name} required maxLength={100} disabled={busy} />
        <InputField label="Quantity" name="quantity" defaultValue={editing.quantity} required maxLength={100} disabled={busy} help="Keep units or descriptions such as ½ cup or to taste." />
        <FormError error={error} />
        <Button type="submit" disabled={busy}>Save item</Button>
        <Button variant="secondary" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
      </form>
    </Modal>}
    {clearing && <Modal title="Clear your shopping list?" onClose={() => {if (!busy) setClearing(false);}}>
      <p>All {list.items.length} items will be removed from this browser’s list.</p>
      <FormError error={error} />
      <Button className="danger-button" disabled={busy} onClick={() => change(() => [], 'Shopping list cleared.', true)}>Clear all items</Button>
      <Button variant="secondary" disabled={busy} onClick={() => setClearing(false)}>Keep list</Button>
    </Modal>}
  </div>;
}

