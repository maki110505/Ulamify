import {translateUi} from '../lib/messages';
import {useEffect, useRef, useState} from 'react';
import {usePantry} from '../context/AppContext';
import {readShoppingList, updateShoppingList, shoppingChanged, groupShoppingItems, shoppingText} from '../lib/shoppingList';
import {Button, Form, FormError, InputField, Modal, Notice} from '../components/ui';
import {useText} from '../context/LanguageContext';
import {ingredientLabel} from '../lib/ingredientLabels';

export default function ShoppingList() {
  const {normalize} = usePantry();
  const {language, t: tx} = useText();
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
    }, "Shopping item updated.");
  }
  async function copy() {
    setError(null);
    try {
      await navigator.clipboard.writeText(shoppingText(list.items, normalize, language));
      setMessage("Shopping list copied.");
      setManualCopy(false);
    } catch {
      setMessage('Copy is unavailable. Select the text below and copy it with your browser.');
      setManualCopy(true);
    }
  }
  const groups = groupShoppingItems(list.items, normalize);
  return <div className="section shopping-page">
    <header className="page-heading">
      <p className="eyebrow">{translateUi("For your next shopping trip", language)}</p>
      <h1 ref={heading} tabIndex={-1}>{translateUi("Your shopping list", language)}</h1>
      <p className="muted">{translateUi("Saved in this browser on this device. Everyone using this browser can access this list.", language)}</p>
    </header>
    {list.warning && <p role="alert" className="field-error">{tx(list.warning)}</p>}
    <p className="small muted">{tx("{left} of {count} items left to buy", {left: list.items.filter(item => !item.bought).length, count: list.items.length})}</p>
    <p className="small">{translateUi("Quantities stay separate for each recipe and its serving count.", language)}</p>
    <div className="row-actions no-print">
      <Button to="/find" variant="secondary">{translateUi("Find more recipes", language)}</Button>
      {list.items.length > 0 && <>
        <Button onClick={copy}>{translateUi("Copy list", language)}</Button>
        <Button variant="secondary" onClick={() => window.print()}>{translateUi("Print list", language)}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => {setError(null); setClearing(true);}}>{translateUi("Clear list", language)}</Button>
      </>}
    </div>
    <p role="status" aria-atomic="true" className="small no-print">{tx(message)}</p>
    {!editing && !clearing && <FormError error={error} />}
    {manualCopy && <section className="stack-form no-print" aria-label={translateUi("Manual copy", language)}>
      <label htmlFor="shopping-copy">{translateUi("Shopping list text", language)}</label>
      <textarea id="shopping-copy" ref={text} value={shoppingText(list.items, normalize, language)} readOnly rows={12} />
      <Button variant="secondary" onClick={() => {text.current?.focus(); text.current?.select();}}>{translateUi("Select list text", language)}</Button>
    </section>}
    {groups.length ? <div className="shopping-groups">{groups.map(group => <section key={group.name} className="shopping-group">
      <h2>{ingredientLabel(group.name, language)}</h2>
      <ul>{group.items.map(item => <li key={item.id} className="shopping-item">
        <label className="shopping-check no-print">
          <input type="checkbox" checked={item.bought} disabled={busy} onChange={event => {
            const bought = event.target.checked;
            setList(current => ({...current, items: current.items.map(row => row.id === item.id ? {...row, bought} : row)}));
            change(items => items.map(row => row.id === item.id ? {...row, bought} : row), bought ? 'Item marked as bought.' : 'Item marked as still needed.');
          }} />
          <span className="sr-only">{translateUi("Bought", language)} {item.quantity} {ingredientLabel(item.name, language)} {translateUi("for", language)} {item.recipeTitle}</span>
        </label>
        <div className={item.bought ? 'shopping-description is-bought' : 'shopping-description'}>
          <p><span className="shopping-print-state" aria-hidden="true">{item.bought ? '[x] ' : '[ ] '}</span>{item.quantity} {ingredientLabel(item.name, language)}</p>
          <p className="small muted">{item.recipeTitle} · {item.servings} {translateUi("servings", language)}</p>
        </div>
        <div className="row-actions no-print">
          <Button variant="ghost" disabled={busy} onClick={() => {setEditing(item); setError(null);}}>{translateUi("Edit", language)}<span className="sr-only"> {ingredientLabel(item.name, language)} {translateUi("for", language)} <span lang="">{item.recipeTitle}</span></span></Button>
          <Button variant="ghost" disabled={busy} onClick={() => change(items => items.filter(row => row.id !== item.id), "Shopping item removed.", true)}>{translateUi("Remove", language)}<span className="sr-only"> {item.name} for {item.recipeTitle}</span></Button>
        </div>
      </li>)}</ul>
    </section>)}</div> : <Notice title={translateUi("Your shopping list is ready.", language)}>{translateUi("Choose missing ingredients from a recipe to start your list.", language)}</Notice>}
    {editing && <Modal title={translateUi("Edit shopping item", language)} onClose={() => {if (!busy) setEditing(null);}}>
      <Form error={error} onError={setError} className="stack-form" onSubmit={save}>
        <p>{editing.recipeTitle} · {editing.servings} {translateUi("servings", language)}</p>
        <InputField label={translateUi("Ingredient", language)} name="name" defaultValue={editing.name} required maxLength={100} disabled={busy} />
        <InputField label={translateUi("Quantity", language)} name="quantity" defaultValue={editing.quantity} required maxLength={100} disabled={busy} help={translateUi("Keep units or descriptions such as ½ cup or to taste.", language)} />
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{translateUi("Save item", language)}</Button>
        <Button variant="secondary" disabled={busy} onClick={() => setEditing(null)}>{translateUi("Cancel", language)}</Button>
      </Form>
    </Modal>}
    {clearing && <Modal title={translateUi("Clear your shopping list?", language)} onClose={() => {if (!busy) setClearing(false);}}>
      <p>{tx("All {count} items will be removed from this browser’s list.", {count: list.items.length})}</p>
      <FormError error={error} />
      <Button className="danger-button" disabled={busy} onClick={() => change(() => [], "Shopping list cleared.", true)}>{translateUi("Clear all items", language)}</Button>
      <Button variant="secondary" disabled={busy} onClick={() => setClearing(false)}>{translateUi("Keep list", language)}</Button>
    </Modal>}
  </div>;
}

