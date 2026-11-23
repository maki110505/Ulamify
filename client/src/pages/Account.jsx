import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { Button, ErrorState, Form, FormError, InputField, Loading } from '../components/ui';
export function RequireAccount({children}) {
  const {ready, user, authError, refreshSession} = useAuth(); const location = useLocation();
  if (!ready) return <div className="section"><Loading /></div>;
  if (!user && authError) return <div className="section"><ErrorState error={authError} retry={refreshSession} /></div>;
  return user ? children : <Navigate replace to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} />;
}
export default function Account({register = false}) {
  const {user, authenticate, ready} = useAuth(); const [params] = useSearchParams(); const navigate = useNavigate(); const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [visible, setVisible] = useState(false);
  const requested = params.get('next') || '/my-recipes'; const next = /^\/(?!\/)[^\\\u0000-\u001f]*$/.test(requested) ? requested : '/my-recipes';
  if (ready && user) return <Navigate to={next} replace />;
  async function submit(event) {
    event.preventDefault(); if (busy) return; setError(null); const values = Object.fromEntries(new FormData(event.currentTarget));
    if (register && values.password !== values.confirmPassword) {setError(Object.assign(new Error('Your passwords don’t match.'), {fields: [{path: 'confirmPassword', message: 'Enter the same password again.'}]})); return;}
    setBusy(true); try {await authenticate(register ? 'register' : 'login', values); navigate(next, {replace: true});} catch (error) {setError(error);} finally {setBusy(false);}
  }
  return (
    <div className={register ? 'section' : 'section auth-layout'}>
      {!register && (
        <section className="auth-story">
          <img src="/images/tinola.png" alt="A bowl of chicken tinola" width="650" height="630" />
          <p className="large-heading">There’s a place<br />at this table for you.</p>
          <p className="muted">Save the recipes you love. Share the ones you grew up with.</p>
        </section>
      )}
      <section className={register ? 'mx-auto flex w-full max-w-[480px] flex-col gap-6' : 'auth-form'}>
        {register ? (
          <h1 className="large-heading">Create an account</h1>
        ) : (
          <>
            <p className="eyebrow">Welcome home</p>
            <h1 className="large-heading">Good to see<br />you again.</h1>
            <p className="muted">Log in to your Ulamify kitchen.</p>
          </>
        )}
        <Form error={error} onError={setError} className="stack-form" onSubmit={submit}>{register && <InputField label="Display name" name="displayName" autoComplete="nickname" placeholder="What should we call you?" minLength={2} maxLength={60} required />}{register && <InputField label="Username" name="username" autoComplete="username" placeholder="Your unique kitchen name" minLength={3} maxLength={30} pattern="[a-zA-Z0-9_-]+" required help="Use 3–30 letters, numbers, underscores or hyphens." />}<InputField label="Email address" name="email" type="email" autoComplete={register ? "email" : "username"} placeholder="you@example.com" required maxLength={254} /><InputField label="Password" name="password" type={visible ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} placeholder={register ? 'Create a password' : 'Enter your password'} minLength={register ? 12 : 1} maxLength={72} required help={register ? 'Use at least 12 characters. A few unrelated words make a memorable password.' : undefined} /><button className="text-button small" type="button" onClick={() => setVisible(v => !v)} aria-pressed={visible}>{visible ? 'Hide password' : 'Show password'}</button>{register && <InputField label="Confirm password" name="confirmPassword" type={visible ? 'text' : 'password'} autoComplete="new-password" placeholder="Re-enter your password" required maxLength={72} />}<FormError error={error} /><Button type="submit" disabled={busy}>{busy ? 'One moment…' : register ? 'Create my account →' : 'Log in →'}</Button><Link to={`/${register ? 'login' : 'register'}?next=${encodeURIComponent(next)}`}>{register ? 'Already have a kitchen? Log in' : 'New around here? Create an account'}</Link>{!register && <><Link to="/forgot-password">Forgot password?</Link><hr /><Link to="/browse" className="small muted">Browse recipes without an account →</Link></>}</Form>
      </section>
    </div>
  );
}
