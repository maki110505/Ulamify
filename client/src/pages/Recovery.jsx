import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '../context/AppContext';
import {send} from '../lib/api';
import {Button, Form, FormError, InputField, Notice} from '../components/ui';

export default function Recovery({admin = false, reset = false}) {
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
    <p className="eyebrow">{admin ? 'Moderation Desk / Account recovery' : 'Your Ulamify account'}</p>
    <h1>{reset ? 'Choose a new password.' : 'Forgot your password?'}</h1>
    {complete ? <Notice title={reset ? 'Your password has been updated.' : 'Check your inbox.'} action={<Button to={login}>{admin ? 'Return to administrator sign-in' : 'Return to log in'}</Button>}>
      {reset ? 'Your previous sign-ins have ended. Sign in again with your new password.' : 'If an eligible account uses that email, a password reset link will arrive shortly. Check your spam folder too. Each link expires after 30 minutes.'}
    </Notice> : reset && !/^[A-Za-z0-9_-]{43}$/.test(token) ? <Notice error title="This reset link is incomplete." action={<Button to={forgot}>Request a new reset link</Button>}>Open the complete link from your email. Reloading this page clears the link from memory.</Notice> : <>
      <p className="muted">{reset ? 'Use at least 12 characters. A password manager can create and save one for you.' : 'Enter the email address you used for your account. We’ll send a link to choose a new password.'}</p>
      <Form className="stack-form" error={error} onError={setError} onSubmit={submit}>
        {!reset ? <InputField label="Email address" name="email" type="email" autoComplete="email" required maxLength={254} /> : <>
          <InputField label="New password" name="password" type={visible ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={72} help="At least 12 characters; no more than 72 UTF-8 bytes." />
          <Button variant="ghost" className="text-button small" aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? 'Hide password' : 'Show password'}</Button>
          <InputField label="Confirm new password" name="confirmPassword" type={visible ? 'text' : 'password'} autoComplete="new-password" required maxLength={72} />
        </>}
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : reset ? 'Update password' : 'Send reset link'}</Button>
        {reset && <Link to={forgot}>Request a new reset link</Link>}
        <Link to={login}>Back to {admin ? 'administrator sign-in' : 'log in'}</Link>
      </Form>
    </>}
  </section>;
  return admin ? <div className="desk-shell"><a className="skip-link" href="#recovery-main">Skip to recovery form</a><header className="desk-mast"><div className="desk-inner desk-top"><Link className="desk-brand" to="/admin"><span className="wordmark">ulamify.</span><span>Moderation Desk</span></Link><Link to={login}>Administrator sign-in</Link></div></header><main id="recovery-main" className="desk-login-main" tabIndex={-1}>{body}</main></div> : <div className="section recovery-page">{body}</div>;
}
