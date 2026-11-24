import {useState} from 'react';
import {Link} from 'react-router-dom';
import {usePantry} from '../context/AppContext';
import {addMissingIngredients} from '../lib/shoppingList';
import {Button} from './ui';
import {useLanguage} from '../context/LanguageContext';

export function ShoppingListButton({recipe, missing, label = 'Add missing to shopping list'}) {
  const {normalize, aliasesReady} = usePantry();
  const {language} = useLanguage();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function add() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await addMissingIngredients(recipe, missing, normalize);
      setMessage(language === 'fil' ? 'Nasa listahan mo na ang mga kulang na sangkap.' : 'Missing ingredients are in your shopping list.');
      setError(result.warning);
    } catch {
      setError('The shopping list could not be updated. It supports up to 1,000 items.');
    } finally {setBusy(false);}
  }
  return <div className="shopping-add">
    <Button variant="secondary" disabled={busy || !aliasesReady || !missing.length} onClick={add}>{busy ? (language === 'fil' ? 'Idinadagdag…' : 'Adding…') : language === 'fil' && label === 'Add missing to shopping list' ? 'Idagdag ang kulang sa listahan' : label}</Button>
    {message && <p className="small" role="status">{message} <Link to="/shopping-list" className="underline">{language === 'fil' ? 'Buksan ang listahan →' : 'Open shopping list →'}</Link></p>}
    {error && <p className="small field-error" role="alert">{error}</p>}
  </div>;
}

