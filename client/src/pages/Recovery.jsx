import {translateUi} from '../lib/messages';
import {LanguagePicker} from '../components/LanguagePicker';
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
    <p className="eyebrow">{admin ? (translateUi("Moderation Desk / Account recovery", language)) : (translateUi("Your Ulamify account", language))}</p>
    <h1>{reset ? (translateUi("Choose a new password.", language)) : (translateUi("Forgot your password?", language))}</h1>
    {complete ? <Notice title={reset ? (translateUi("Your password has been updated.", language)) : (translateUi("Check your inbox.", language))} action={<Button to={login}>{admin ? (translateUi("Return to administrator sign-in", language)) : (translateUi("Return to log in", language))}</Button>}>
      {reset ? (translateUi("Your previous sign-ins have ended. Sign in again with your new password.", language)) : (translateUi("If an eligible account uses that email, a password reset link will arrive shortly. Check your spam folder too. Each link expires after 30 minutes.", language))}
    </Notice> : reset && !/^[A-Za-z0-9_-]{43}$/.test(token) ? <Notice error title={translateUi("This reset link is incomplete.", language)} action={<Button to={forgot}>{translateUi("Request a new reset link", language)}</Button>}>{translateUi("Open the complete link from your email. Reloading this page clears the link from memory.", language)}</Notice> : <>
      <p className="muted">{reset ? (translateUi("Use at least 12 characters. A password manager can create and save one for you.", language)) : (translateUi("Enter the email address you used for your account. We’ll send a link to choose a new password.", language))}</p>
      <Form className="stack-form" error={error} onError={setError} onSubmit={submit}>
        {!reset ? <InputField label="Email address" name="email" type="email" autoComplete="email" required maxLength={254} /> : <>
          <InputField label={translateUi("New password", language)} name="password" type={visible ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={72} help={translateUi("At least 12 characters; no more than 72 UTF-8 bytes.", language)} />
          <Button variant="ghost" className="text-button small" aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? (translateUi("Hide password", language)) : (translateUi("Show password", language))}</Button>
          <InputField label={translateUi("Confirm new password", language)} name="confirmPassword" type={visible ? 'text' : 'password'} autoComplete="new-password" required maxLength={72} />
        </>}
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? (translateUi("Please wait…", language)) : reset ? (translateUi("Update password", language)) : (translateUi("Send reset link", language))}</Button>
        {reset && <Link to={forgot}>{translateUi("Request a new reset link", language)}</Link>}
        <Link to={login}>{translateUi(admin ? "Back to administrator sign-in" : "Back to log in", language)}</Link>
      </Form>
    </>}
  </section>;
  return admin ? <div className="desk-shell" lang={language}><a className="skip-link" href="#recovery-main">{translateUi("Skip to recovery form", language)}</a><header className="desk-mast"><div className="desk-inner desk-top"><Link className="desk-brand" to="/admin"><span className="wordmark">ulamify.</span><span>{translateUi("Moderation Desk", language)}</span></Link><LanguagePicker /><Link to={login}>{translateUi("Administrator sign-in", language)}</Link></div></header><main id="recovery-main" className="desk-login-main" tabIndex={-1}>{body}</main></div> : <div className="section recovery-page">{body}</div>;
}
