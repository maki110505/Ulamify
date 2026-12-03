import {translateUi} from '../lib/messages';
import { useState } from 'react';
import {useLanguage} from '../context/LanguageContext';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { Button, ErrorState, Form, FormError, InputField, Loading } from '../components/ui';
import ConfirmationPending from '../components/ConfirmationPending';
export function RequireAccount({children}) {
  const {ready, user, authError, refreshSession} = useAuth(); const location = useLocation();
  if (!ready) return <div className="section"><Loading /></div>;
  if (!user && authError) return <div className="section"><ErrorState error={authError} retry={refreshSession} /></div>;
  return user ? children : <Navigate replace to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} />;
}
export default function Account({register = false}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const {user, authenticate, ready} = useAuth(); const [params] = useSearchParams(); const navigate = useNavigate(); const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [visible, setVisible] = useState(false);
  const requested = params.get('next') || '/my-recipes'; const next = /^\/(?!\/)[^\\\u0000-\u001f]*$/.test(requested) ? requested : '/my-recipes';
  const [signupStarted, setSignupStarted] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState('');
  if (ready && user) return <Navigate to={register && signupStarted ? '/welcome' : next} replace />;
  async function submit(event) {
    event.preventDefault(); if (busy) return; setError(null); const values = Object.fromEntries(new FormData(event.currentTarget));
    if (register && values.password !== values.confirmPassword) {setError(Object.assign(new Error('Your passwords don’t match.'), {fields: [{path: 'confirmPassword', message: 'Enter the same password again.'}]})); return;}
    setBusy(true); setSignupStarted(register); try {const result = await authenticate(register ? 'register' : 'login', values); if (result.verificationRequired) {setConfirmationEmail(values.email); return;} navigate(register ? '/welcome' : next, {replace: true});} catch (error) {setSignupStarted(false); setError(error);} finally {setBusy(false);}
  }
  if (confirmationEmail) return <div className="section recovery-page"><ConfirmationPending email={confirmationEmail} /></div>;
  return (
    <div className={register ? 'section' : 'section auth-layout'}>
      {!register && (
        <section className="auth-story">
          <img src="/images/tinola.png" alt="A bowl of chicken tinola" width="650" height="630" />
          <p className="large-heading">{translateUi("There’s a place at this table for you.", language)}</p>
          <p className="muted">{translateUi("Save the recipes you love. Share the ones you grew up with.", language)}</p>
        </section>
      )}
      <section className={register ? 'mx-auto flex w-full max-w-[480px] flex-col gap-6' : 'auth-form'}>
        {register ? (
          <h1 className="large-heading">{translateUi("Create an account", language)}</h1>
        ) : (
          <>
            <p className="eyebrow">{translateUi("Welcome home", language)}</p>
            <h1 className="large-heading">{translateUi("Good to see you again.", language)}</h1>
            <p className="muted">{translateUi("Log in to your Ulamify kitchen.", language)}</p>
          </>
        )}
        <Form error={error} onError={setError} className="stack-form" onSubmit={submit}>{register && <InputField label={translateUi("Display name", language)} name="displayName" autoComplete="nickname" placeholder={translateUi("What should we call you?", language)} minLength={2} maxLength={60} required />}{register && <InputField label={translateUi("Username", language)} name="username" autoComplete="username" placeholder={translateUi("Your unique kitchen name", language)} minLength={3} maxLength={30} pattern="[a-zA-Z0-9_-]+" required help={translateUi("Use 3–30 letters, numbers, underscores or hyphens.", language)} />}<InputField label={translateUi("Email address", language)} name="email" type="email" autoComplete={register ? "email" : "username"} placeholder="you@example.com" required maxLength={254} /><InputField label={translateUi("Password", language)} name="password" type={visible ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} placeholder={register ? (translateUi("Create a password", language)) : (translateUi("Enter your password", language))} minLength={register ? 12 : 1} maxLength={72} required help={register ? (translateUi("Use at least 12 characters. A few unrelated words make a memorable password.", language)) : undefined} /><button className="text-button small" type="button" onClick={() => setVisible(v => !v)} aria-pressed={visible}>{visible ? (translateUi("Hide password", language)) : (translateUi("Show password", language))}</button>{register && <InputField label={translateUi("Confirm password", language)} name="confirmPassword" type={visible ? 'text' : 'password'} autoComplete="new-password" placeholder={translateUi("Re-enter your password", language)} required maxLength={72} />}<FormError error={error} /><Button type="submit" disabled={busy}>{busy ? (translateUi("One moment…", language)) : register ? (translateUi("Create my account →", language)) : (translateUi("Log in →", language))}</Button><Link to={`/${register ? 'login' : 'register'}?next=${encodeURIComponent(next)}`}>{register ? (translateUi("Already have a kitchen? Log in", language)) : (translateUi("New around here? Create an account", language))}</Link>{!register && <><Link to="/forgot-password">{translateUi("Forgot password?", language)}</Link><hr /><Link to="/browse" className="small muted">{translateUi("Browse recipes without an account →", language)}</Link></>}</Form>
      </section>
    </div>
  );
}
