import {useEffect, useState} from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {useAuth} from '../context/AppContext';
import {useLanguage} from '../context/LanguageContext';
import {Button, Form, FormError} from '../components/ui';

export default function ConfirmEmail() {
  const {language} = useLanguage(); const fil = language === 'fil'; const {authenticate} = useAuth(); const navigate = useNavigate();
  const [credentials] = useState(() => Object.fromEntries(new URLSearchParams(window.location.hash.slice(1))));
  const [error, setError] = useState(null); const [busy, setBusy] = useState(false);
  useEffect(() => {if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname);}, []);
  const valid = /^[A-Za-z0-9_-]{43}$/.test(credentials.token || '') && /^[0-9a-f-]{36}$/i.test(credentials.id || '');
  async function confirm(event) {
    event.preventDefault(); if (!valid || busy) return; setBusy(true); setError(null);
    try {await authenticate('confirm-email', credentials); navigate('/welcome', {replace: true});} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <div className="section recovery-page"><section className="recovery-form">
    <p className="eyebrow">Ulamify · {fil ? 'Kumpirmahin ang email' : 'Email confirmation'}</p>
    <h1>{fil ? 'Kumpirmahin ang email mo.' : 'Confirm your email.'}</h1>
    <p className="muted">{valid ? (fil ? 'Pindutin ang button para tapusin ang paggawa ng account at simulan ang Ulamify setup mo.' : 'Choose the button below to finish creating your account and start your Ulamify setup.') : (fil ? 'Buksan ang pinakabagong link sa email. Kung nagamit o nag-expire na ito, mag-log in para humiling ng bago.' : 'Open the newest link from your email. If it has expired or was already used, log in to request a new one.')}</p>
    {valid && <Form onSubmit={confirm} error={error} onError={setError} className="stack-form"><FormError error={error} /><Button type="submit" disabled={busy}>{busy ? (fil ? 'Kinukumpirma…' : 'Confirming…') : (fil ? 'Kumpirmahin ang email' : 'Confirm email')}</Button></Form>}
    <Link to="/login">{fil ? 'Bumalik sa pag-log in' : 'Back to log in'}</Link>
  </section></div>;
}
