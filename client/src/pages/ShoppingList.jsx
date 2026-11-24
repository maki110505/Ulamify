import {useEffect, useRef, useState} from 'react';
import {usePantry} from '../context/AppContext';
import {readShoppingList, updateShoppingList, shoppingChanged, groupShoppingItems, shoppingText} from '../lib/shoppingList';
import {Button, FormError, InputField, Modal, Notice} from '../components/ui';
import {useLanguage} from '../context/LanguageContext';
import {ingredientLabel} from '../lib/ingredientLabels';

export default function ShoppingList() {
  const {normalize} = usePantry();
  const {language} = useLanguage();
  const t = (en, fil) => language === 'fil' ? fil : en;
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
    }, t('Shopping item updated.', 'Nabago ang bibilhin.'));
  }
  async function copy() {
    setError(null);
    try {
      await navigator.clipboard.writeText(shoppingText(list.items, normalize, language));
      setMessage(t('Shopping list copied.', 'Nakopya ang listahan.'));
      setManualCopy(false);
    } catch {
      setMessage('Copy is unavailable. Select the text below and copy it with your browser.');
      setManualCopy(true);
    }
  }
  const groups = groupShoppingItems(list.items, normalize);
  return <div className="section shopping-page">
    <header className="page-heading">
      <p className="eyebrow">{t("For your next shopping trip", "Para sa susunod mong pamimili")}</p>
      <h1 ref={heading} tabIndex={-1}>{t("Your shopping list", "Listahan ng pamimili")}</h1>
      <p className="muted">{t("Saved in this browser on this device. Everyone using this browser can access this list.", "Naka-save ito sa browser at device na ito. Makikita ito ng sinumang gumagamit ng browser na ito.")}</p>
    </header>
    {list.warning && <p role="alert" className="field-error">{list.warning}</p>}
    <p className="small muted">{language === 'fil' ? `${list.items.filter(item => !item.bought).length} sa ${list.items.length} ang bibilhin pa` : `${list.items.filter(item => !item.bought).length} of ${list.items.length} items left to buy`}</p>
    <p className="small">{t("Quantities stay separate for each recipe and its serving count.", "Hiwalay ang dami para sa bawat recipe at bilang ng serving.")}</p>
    <div className="row-actions no-print">
      <Button to="/find" variant="secondary">{t("Find more recipes", "Maghanap pa ng recipe")}</Button>
      {list.items.length > 0 && <>
        <Button onClick={copy}>{t("Copy list", "Kopyahin ang listahan")}</Button>
        <Button variant="secondary" onClick={() => window.print()}>{t("Print list", "I-print ang listahan")}</Button>
        <Button variant="ghost" disabled={busy} onClick={() => {setError(null); setClearing(true);}}>{t("Clear list", "Burahin ang listahan")}</Button>
      </>}
    </div>
    <p role="status" aria-atomic="true" className="small no-print">{message}</p>
    {!editing && !clearing && <FormError error={error} />}
    {manualCopy && <section className="stack-form no-print" aria-label={t("Manual copy", "Manwal na pagkopya")}>
      <label htmlFor="shopping-copy">{t("Shopping list text", "Teksto ng listahan")}</label>
      <textarea id="shopping-copy" ref={text} value={shoppingText(list.items, normalize, language)} readOnly rows={12} />
      <Button variant="secondary" onClick={() => {text.current?.focus(); text.current?.select();}}>{t("Select list text", "Piliin ang teksto")}</Button>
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
          <span className="sr-only">{t("Bought", "Nabili na")} {item.quantity} {ingredientLabel(item.name, language)} {t("for", "para sa")} {item.recipeTitle}</span>
        </label>
        <div className={item.bought ? 'shopping-description is-bought' : 'shopping-description'}>
          <p><span className="shopping-print-state" aria-hidden="true">{item.bought ? '[x] ' : '[ ] '}</span>{item.quantity} {ingredientLabel(item.name, language)}</p>
          <p className="small muted">{item.recipeTitle} · {item.servings} {t('servings', 'serving')}</p>
        </div>
        <div className="row-actions no-print">
          <Button variant="ghost" disabled={busy} onClick={() => {setEditing(item); setError(null);}}>{t('Edit', 'Baguhin')}<span className="sr-only"> {item.name} for {item.recipeTitle}</span></Button>
          <Button variant="ghost" disabled={busy} onClick={() => change(items => items.filter(row => row.id !== item.id), t('Shopping item removed.', 'Naalis ang bibilhin.'), true)}>{t('Remove', 'Alisin')}<span className="sr-only"> {item.name} for {item.recipeTitle}</span></Button>
        </div>
      </li>)}</ul>
    </section>)}</div> : <Notice title={t("Your shopping list is ready.", "Handa na ang listahan mo.")}>{t("Choose missing ingredients from a recipe to start your list.", "Piliin ang mga kulang na sangkap sa isang recipe upang simulan ang listahan.")}</Notice>}
    {editing && <Modal title={t("Edit shopping item", "Baguhin ang bibilhin")} onClose={() => {if (!busy) setEditing(null);}}>
      <form className="stack-form" onSubmit={save}>
        <p>{editing.recipeTitle} · {editing.servings} servings</p>
        <InputField label={t("Ingredient", "Sangkap")} name="name" defaultValue={editing.name} required maxLength={100} disabled={busy} />
        <InputField label={t("Quantity", "Dami")} name="quantity" defaultValue={editing.quantity} required maxLength={100} disabled={busy} help={t("Keep units or descriptions such as ½ cup or to taste.", "Isama ang yunit o paglalarawan tulad ng ½ tasa o ayon sa panlasa.")} />
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{t("Save item", "I-save")}</Button>
        <Button variant="secondary" disabled={busy} onClick={() => setEditing(null)}>{t("Cancel", "Kanselahin")}</Button>
      </form>
    </Modal>}
    {clearing && <Modal title={t("Clear your shopping list?", "Burahin ang listahan ng pamimili?")} onClose={() => {if (!busy) setClearing(false);}}>
      <p>All {list.items.length} items will be removed from this browser’s list.</p>
      <FormError error={error} />
      <Button className="danger-button" disabled={busy} onClick={() => change(() => [], t('Shopping list cleared.', 'Nabura ang listahan.'), true)}>{t("Clear all items", "Burahin lahat")}</Button>
      <Button variant="secondary" disabled={busy} onClick={() => setClearing(false)}>{t("Keep list", "Panatilihin")}</Button>
    </Modal>}
  </div>;
}

