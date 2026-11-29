import {translateUi} from '../lib/messages';
import {useState} from 'react';
import {Link} from 'react-router-dom';
import {usePantry} from '../context/AppContext';
import {addMissingIngredients} from '../lib/shoppingList';
import {api} from '../lib/api';
import {Button} from './ui';
import {useText} from '../context/LanguageContext';
import {translateMessage, messageLanguage} from '../lib/formLanguage';

export function ShoppingListButton({recipe, missing, label = 'Add missing to shopping list'}) {
  const {normalize, aliasesReady} = usePantry();
  const {language, t} = useText();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function add() {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      let full = recipe;
      if (recipe.summary) {
        try {full = await api('/recipes/' + encodeURIComponent(recipe.id));}
        catch (error) {setError(error.message); return;}
      }
      const result = await addMissingIngredients(full, missing, normalize);
      setMessage('Missing ingredients are in your shopping list.');
      setError(result.warning);
    } catch {
      setError('The shopping list could not be updated. It supports up to 1,000 items.');
    } finally {setBusy(false);}
  }
  return <div className="shopping-add">
    <Button variant="secondary" disabled={busy || !aliasesReady || !missing.length} onClick={add}>{busy ? (translateUi("Adding…", language)) : language === 'fil' && label === 'Add missing to shopping list' ? 'Idagdag ang kulang sa listahan' : label}</Button>
    {message && <p className="small" role="status">{t(message)} <Link to="/shopping-list" className="underline">{translateUi("Open shopping list →", language)}</Link></p>}
    {error && <p className="small field-error" role="alert" lang={messageLanguage(error, language)}>{translateMessage(error, language)}</p>}
  </div>;
}

