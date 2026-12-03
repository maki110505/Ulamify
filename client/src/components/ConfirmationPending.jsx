import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {useLanguage} from '../context/LanguageContext';
import {send} from '../lib/api';
import {Button, FormError} from './ui';

export default function ConfirmationPending({email}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const [seconds, setSeconds] = useState(60); const [busy, setBusy] = useState(false); const [error, setError] = useState(null); const [sent, setSent] = useState(false);
  useEffect(() => {if (!seconds) return; const timer = setTimeout(() => setSeconds(value => value - 1), 1000); return () => clearTimeout(timer);}, [seconds]);
  async function resend() {
    if (seconds || busy) return; setBusy(true); setError(null);
    try {await send('/auth/resend-confirmation', 'POST', {email}); setSent(true); setSeconds(60);} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return <section className="recovery-form" aria-labelledby="confirmation-pending-title">
    <p className="eyebrow">Ulamify · {fil ? 'Kumpirmahin ang email' : 'Email confirmation'}</p>
    <h1 id="confirmation-pending-title">{fil ? 'Isang hakbang na lang.' : 'One last step.'}</h1>
    <p>{fil ? 'Buksan ang email na ipinadala sa' : 'Open the email sent to'} <strong className="break-all">{email}</strong>.</p>
    <p className="muted">{fil ? 'Pindutin ang “Confirm email” para matapos ang paggawa ng account. May bisa ang link sa loob ng 30 minuto. Tingnan din ang Spam folder.' : 'Choose “Confirm email” to finish creating your account. The link lasts 30 minutes. Check your Spam folder too.'}</p>
    <div className="stack-form"><Button onClick={resend} disabled={busy || seconds > 0}>{busy ? (fil ? 'Ipinapadala…' : 'Sending…') : seconds ? (fil ? `Magpadala ulit sa ${seconds}s` : `Resend in ${seconds}s`) : (fil ? 'Ipadala muli ang email' : 'Resend confirmation email')}</Button>
      <FormError error={error} /><p role="status" className="small muted">{sent ? (fil ? 'Humiling ka ng bagong email. Gamitin ang pinakabagong link.' : 'A new email was requested. Use the newest link.') : ''}</p>
      <Link to="/login">{fil ? 'Bumalik sa pag-log in' : 'Back to log in'}</Link>
    </div>
  </section>;
}
