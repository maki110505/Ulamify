import {useEffect, useState} from 'react';
import {useLanguage} from '../context/LanguageContext';
import {Link} from 'react-router-dom';
import {useAuth} from '../context/AppContext';
import {send} from '../lib/api';
import {Button, Form, FormError, InputField, Notice} from '../components/ui';

export default function Recovery({admin = false, reset = false}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const auth = useAuth(); const prefix = admin ? '/admin' : '/auth';
  const login = admin ? '/admin/login' : '/login'; const forgot = admin ? '/admin/forgot-password' : '/forgot-password';
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '');
  const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [complete, setComplete] = useState(false); const [visible, setVisible] = useState(false);
  useEffect(() => {
    // Tokens stay in memory and the email, not the address bar, history entry or request URL.
    if (reset && window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  }, [reset]);
  async function submit(event) {
    event.preventDefault(); if (busy) return; setError(null);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (reset && values.password !== values.confirmPassword) {setError(Object.assign(new Error('Your passwords don’t match.'), {fields: [{path: 'confirmPassword', message: 'Enter the same password again.'}]})); return;}
    setBusy(true);
    try {
      await send(prefix + (reset ? '/reset-password' : '/forgot-password'), 'POST', reset ? {...values, token} : values);
      if (reset && auth?.refreshSession) await auth.refreshSession();
      setComplete(true);
    } catch (error) {setError(error);} finally {setBusy(false);}
  }
  const body = <section className="recovery-form">
    <p className="eyebrow">{admin ? 'Moderation Desk / Account recovery' : (fil ? 'Iyong Ulamify account' : 'Your Ulamify account')}</p>
    <h1>{reset ? (fil ? 'Pumili ng bagong password.' : 'Choose a new password.') : (fil ? 'Nakalimutan mo ang password mo?' : 'Forgot your password?')}</h1>
    {complete ? <Notice title={reset ? (fil ? 'Nabago na ang iyong password.' : 'Your password has been updated.') : (fil ? 'Tingnan ang iyong inbox.' : 'Check your inbox.')} action={<Button to={login}>{admin ? (fil ? 'Bumalik sa admin sign-in' : 'Return to administrator sign-in') : (fil ? 'Bumalik sa pag-log in' : 'Return to log in')}</Button>}>
      {reset ? (fil ? 'Natapos na ang mga naunang pag-log in. Mag-log in muli gamit ang bagong password.' : 'Your previous sign-ins have ended. Sign in again with your new password.') : (fil ? 'Kung may account na gumagamit ng email na iyan, makakatanggap ito ng reset link. Tingnan din ang spam folder. Mapapaso ang link pagkalipas ng 30 minuto.' : 'If an eligible account uses that email, a password reset link will arrive shortly. Check your spam folder too. Each link expires after 30 minutes.')}
    </Notice> : reset && !/^[A-Za-z0-9_-]{43}$/.test(token) ? <Notice error title={fil ? 'Hindi kumpleto ang reset link na ito.' : 'This reset link is incomplete.'} action={<Button to={forgot}>Request a new reset link</Button>}>{fil ? 'Buksan ang buong link mula sa iyong email. Nawawala sa pahinang ito ang link kapag ni-reload.' : 'Open the complete link from your email. Reloading this page clears the link from memory.'}</Notice> : <>
      <p className="muted">{reset ? (fil ? 'Gumamit ng hindi bababa sa 12 character. Maaaring gumawa at mag-save ang password manager para sa iyo.' : 'Use at least 12 characters. A password manager can create and save one for you.') : (fil ? 'Ilagay ang email address ng iyong account. Magpapadala kami ng link para pumili ng bagong password.' : 'Enter the email address you used for your account. We’ll send a link to choose a new password.')}</p>
      <Form className="stack-form" error={error} onError={setError} onSubmit={submit}>
        {!reset ? <InputField label="Email address" name="email" type="email" autoComplete="email" required maxLength={254} /> : <>
          <InputField label={fil ? 'Bagong password' : 'New password'} name="password" type={visible ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={72} help={fil ? 'Hindi bababa sa 12 character at hindi hihigit sa 72 UTF-8 bytes.' : 'At least 12 characters; no more than 72 UTF-8 bytes.'} />
          <Button variant="ghost" className="text-button small" aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? (fil ? 'Itago ang password' : 'Hide password') : (fil ? 'Ipakita ang password' : 'Show password')}</Button>
          <InputField label={fil ? 'Kumpirmahin ang bagong password' : 'Confirm new password'} name="confirmPassword" type={visible ? 'text' : 'password'} autoComplete="new-password" required maxLength={72} />
        </>}
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? (fil ? 'Sandali lang…' : 'Please wait…') : reset ? (fil ? 'Palitan ang password' : 'Update password') : (fil ? 'Ipadala ang reset link' : 'Send reset link')}</Button>
        {reset && <Link to={forgot}>Request a new reset link</Link>}
        <Link to={login}>Back to {admin ? 'administrator sign-in' : 'log in'}</Link>
      </Form>
    </>}
  </section>;
  return admin ? <div className="desk-shell"><a className="skip-link" href="#recovery-main">Skip to recovery form</a><header className="desk-mast"><div className="desk-inner desk-top"><Link className="desk-brand" to="/admin"><span className="wordmark">ulamify.</span><span>Moderation Desk</span></Link><Link to={login}>Administrator sign-in</Link></div></header><main id="recovery-main" className="desk-login-main" tabIndex={-1}>{body}</main></div> : <div className="section recovery-page">{body}</div>;
}
