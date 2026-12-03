import {LanguagePicker} from '../components/LanguagePicker';
import {useEffect, useState} from 'react';
import {useLanguage} from '../context/LanguageContext';
import {Link} from 'react-router-dom';
import {useAuth} from '../context/AppContext';
import {send} from '../lib/api';
import {Button, Form, FormError, InputField, Notice} from '../components/ui';

export default function Recovery({admin = false, reset = false}) {
  const {language} = useLanguage(); const fil = language === 'fil'; const auth = useAuth();
  const prefix = admin ? '/admin' : '/auth'; const login = admin ? '/admin/login' : '/login';
  const [email, setEmail] = useState(''); const [stage, setStage] = useState(reset ? 'code' : 'email');
  const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [visible, setVisible] = useState(false);
  const [seconds, setSeconds] = useState(0); const [notice, setNotice] = useState('');
  useEffect(() => {if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname);}, []);
  useEffect(() => {if (!seconds) return; const timer = setTimeout(() => setSeconds(value => value - 1), 1000); return () => clearTimeout(timer);}, [seconds]);
  async function requestCode() {
    await send(prefix + '/forgot-password', 'POST', {email}); setSeconds(60);
    setNotice(fil ? 'Kung may karapat-dapat na account, ipapadala ang code. Tingnan din ang Spam folder.' : 'If an eligible account uses that email, a code will arrive shortly. Check Spam too.');
  }
  async function submit(event) {
    event.preventDefault(); if (busy) return; setError(null); setBusy(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      if (stage === 'email') {await requestCode(); setStage('code');}
      else {
        if (values.password !== values.confirmPassword) throw Object.assign(new Error('Your passwords don’t match.'), {fields: [{path: 'confirmPassword', message: 'Enter the same password again.'}]});
        await send(prefix + '/reset-password', 'POST', {...values, email});
        if (auth?.refreshSession) await auth.refreshSession(); setStage('done');
      }
    } catch (error) {setError(error);} finally {setBusy(false);}
  }
  async function resend() {if (busy || seconds) return; setBusy(true); setError(null); try {await requestCode();} catch (error) {setError(error);} finally {setBusy(false);}}
  const body = <section className="recovery-form">
    <p className="eyebrow">{admin ? (fil ? 'Moderation Desk / Pagbawi ng account' : 'Moderation Desk / Account recovery') : (fil ? 'Ang Ulamify account mo' : 'Your Ulamify account')}</p>
    <h1>{stage === 'email' ? (fil ? 'Nakalimutan ang password?' : 'Forgot your password?') : stage === 'done' ? (fil ? 'Napalitan na ang password mo.' : 'Your password has been updated.') : (fil ? 'Bumalik sa account mo.' : 'Let’s get you back in.')}</h1>
    {stage === 'done' ? <Notice action={<Button to={login}>{admin ? (fil ? 'Bumalik sa admin sign-in' : 'Return to administrator sign-in') : (fil ? 'Bumalik sa pag-log in' : 'Return to log in')}</Button>}>{fil ? 'Natapos na ang mga dating sign-in. Mag-log in gamit ang bagong password.' : 'Your previous sign-ins have ended. Sign in again with your new password.'}</Notice> : <>
      <p className="muted">{stage === 'email' ? (fil ? 'Ilagay ang email ng account mo. Magpapadala kami ng anim na digit na reset code.' : 'Enter your account email. We’ll send a six-digit password reset code.') : (fil ? 'Ilagay ang code mula sa email at pumili ng bagong password. May bisa ang code sa loob ng 10 minuto.' : 'Enter the code from your email and choose a new password. The code lasts 10 minutes.')}</p>
      <p role="status" className="small muted">{notice}</p>
      <Form className="stack-form" error={error} onError={setError} onSubmit={submit}>
        <InputField label="Email address" name="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} readOnly={stage === 'code' && !reset} />
        {stage === 'code' && <>
          <InputField label={fil ? 'Anim na digit na code' : 'Six-digit code'} name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required help={fil ? 'Maaaring i-paste ang buong code.' : 'You can paste the entire code.'} />
          <InputField label={fil ? 'Bagong password' : 'New password'} name="password" type={visible ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={72} help={fil ? 'Hindi bababa sa 12 character; hanggang 72 UTF-8 byte.' : 'At least 12 characters; no more than 72 UTF-8 bytes.'} />
          <button type="button" className="text-button small" aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? (fil ? 'Itago ang password' : 'Hide password') : (fil ? 'Ipakita ang password' : 'Show password')}</button>
          <InputField label={fil ? 'Kumpirmahin ang bagong password' : 'Confirm new password'} name="confirmPassword" type={visible ? 'text' : 'password'} autoComplete="new-password" required maxLength={72} />
        </>}
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? (fil ? 'Sandali…' : 'Please wait…') : stage === 'email' ? (fil ? 'Ipadala ang reset code' : 'Send reset code') : (fil ? 'Palitan ang password' : 'Update password')}</Button>
        {stage === 'code' && <>
          <Button variant="ghost" onClick={resend} disabled={busy || seconds > 0 || !email}>{seconds ? (fil ? 'Magpadala ulit sa ' + seconds + 's' : 'Resend in ' + seconds + 's') : (fil ? 'Magpadala ng bagong code' : 'Resend code')}</Button>
          <button type="button" className="text-button" onClick={() => {setStage('email'); setError(null); setNotice('');}}>{fil ? 'Gumamit ng ibang email' : 'Use a different email'}</button>
        </>}
        <Link to={login}>{fil ? 'Bumalik sa pag-log in' : 'Back to log in'}</Link>
      </Form>
    </>}
  </section>;
  return admin ? <div className="desk-shell" lang={language}><a className="skip-link" href="#recovery-main">{fil ? 'Lumaktaw sa recovery form' : 'Skip to recovery form'}</a><header className="desk-mast"><div className="desk-inner desk-top"><Link className="desk-brand" to="/admin"><span className="wordmark">ulamify.</span><span>Moderation Desk</span></Link><LanguagePicker /><Link to={login}>{fil ? 'Admin sign-in' : 'Administrator sign-in'}</Link></div></header><main id="recovery-main" className="desk-login-main" tabIndex={-1}>{body}</main></div> : <div className="section recovery-page">{body}</div>;
}
