import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useResource } from '../hooks/useResource';
import { send } from '../lib/api';
import { Button, ErrorState, Form, FormError, InputField, Modal } from '../components/ui';

const sections = {overview: 'Overview', reports: 'Reports', users: 'Accounts', history: 'History'};
const when = date => new Date(date).toLocaleString(undefined, {dateStyle: 'medium', timeStyle: 'short'});
function waiting(date) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(date)) / 60000));
  if (minutes < 1) return 'Less than a minute';
  if (minutes < 60) return minutes + ' min';
  if (minutes < 1440) return Math.floor(minutes / 60) + ' hr';
  return Math.floor(minutes / 1440) + ' days';
}
function Pending() { return <p role="status" className="muted">Loading the desk…</p>; }

function SignIn({onSuccess}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await send('/admin/login', 'POST', Object.fromEntries(new FormData(event.currentTarget)));
      onSuccess();
    } catch (err) {setError(err);} finally {setBusy(false);}
  }
  return <section className="desk-signin">
    <div><p className="desk-kicker">Moderation Desk</p><h1>Administrator sign-in</h1>
      <Form error={error} onError={setError} className="stack-form" onSubmit={submit}>
        <InputField label="Email address" name="email" type="email" autoComplete="username" required maxLength={254} />
        <InputField label="Password" name="password" type="password" autoComplete="current-password" required maxLength={72} />
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in to the desk →'}</Button><Link to="/admin/forgot-password">Forgot password?</Link>
      </Form>
    </div>
  </section>;
}

function Decision({entry}) {
  const event = entry.targetType === 'account' ? entry.action + ' an account'
    : entry.action === 'dismissed' ? 'dismissed a ' + entry.targetType + ' report' : 'removed a ' + entry.targetType;
  return <article className="desk-entry">
    <time className="small muted" dateTime={entry.decidedAt}>{when(entry.decidedAt)}</time>
    <p><strong>{entry.moderator}</strong> {event}</p>
    <p>{entry.label}</p>
    {entry.recipeTitle && entry.targetType === 'review' && <p className="small">On {entry.recipeTitle}</p>}
    <p className="small muted">Reason · {entry.reason}</p>
  </article>;
}

function Pager({data, onPage}) {
  const pages = Math.ceil(data.total / data.pageSize);
  if (pages <= 1) return null;
  return <nav className="row-actions" aria-label="Pagination">
    <Button variant="secondary" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</Button>
    <span>Page {data.page} of {pages}</span>
    <Button variant="secondary" disabled={data.page >= pages} onClick={() => onPage(data.page + 1)}>Next</Button>
  </nav>;
}
function History({userId}) {
  const [page, setPage] = useState(1);
  const result = useResource('/admin/history?' + new URLSearchParams({page, ...(userId ? {userId} : {})}));
  if (result.loading) return <Pending />;
  if (result.error) return <ErrorState error={result.error} retry={result.reload} />;
  return <>{result.data.items.length ? result.data.items.map(entry => <Decision key={entry.id} entry={entry} />)
    : <p className="muted">No recorded decisions{userId ? ' for this account' : ''}.</p>}
    <Pager data={result.data} onPage={setPage} /></>;
}

function Overview() {
  const result = useResource('/admin/overview');
  if (result.loading) return <Pending />;
  if (result.error) return <ErrorState error={result.error} retry={result.reload} />;
  const {openCount, oldestAt, nextReports, latestDecision} = result.data;
  return <div className="desk-columns">
    <section>
      <div className="desk-section-title"><h2>{openCount ? 'Needs review' : 'All reports reviewed'}</h2>
        <span className={'desk-count' + (openCount ? ' waiting' : '')}>{openCount} open</span></div>
      {oldestAt && <p className="small muted">Oldest report waiting · {waiting(oldestAt)}</p>}
      <ul>{nextReports.map(report => <li key={report.id} className="desk-entry">
        <div className="desk-section-title"><div><p className="desk-kicker">{report.targetType} report</p>
          <h3>{report.reason}</h3></div><Link className="desk-link" aria-label={'Review ' + report.reason + ' report'} to={'/admin?view=reports&id=' + report.id}>Review →</Link></div>
        <p className="line-clamp-2">{report.excerpt}</p><time className="small muted" dateTime={report.createdAt}>{when(report.createdAt)}</time>
      </li>)}</ul>
    </section>
    <aside className="desk-detail"><h2>Latest decision</h2>
      {latestDecision ? <Decision entry={latestDecision} /> : <p className="muted">No decisions recorded yet.</p>}
      <Link className="desk-link" to="/admin?view=history">View decision history →</Link></aside>
  </div>;
}

function ActionDialog({action, onClose, onSaved}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const {account, report, decision} = action;
  const title = account ? (account.isBanned ? 'Unban' : 'Ban') + ' @' + account.username + '?'
    : decision === 'remove' ? 'Remove this ' + report.targetType + '?' : 'Dismiss this report?';
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const reason = new FormData(event.currentTarget).get('reason').trim();
    if (account && !reason) {setError(new Error('Enter a reason for this account decision.')); return;}
    setBusy(true);
    setError(null);
    try {
      if (account) await send('/admin/users/' + account.id + '/ban', 'PATCH', {isBanned: !account.isBanned, reason});
      else await send('/admin/reports/' + report.id, 'PATCH', {decision, note: reason});
      onSaved();
    } catch (err) {setError(err);} finally {setBusy(false);}
  }
  return <Modal title={title} onClose={() => {if (!busy) onClose();}}>
    <Form error={error} onError={setError} className="stack-form" onSubmit={submit}>
      {account ? <p>{account.isBanned ? 'This member will be able to sign in again.' : 'This member will be signed out and blocked from signing in.'}</p>
        : <><blockquote>{report.excerpt}</blockquote><p>{decision === 'remove' ? 'This removes the reported content.' : 'The content will stay available.'}</p></>}
      <InputField label={account ? 'Reason for this decision' : 'Moderator note (optional)'} name="reason" multiline required={Boolean(account)} maxLength={1000} disabled={busy} />
      <FormError error={error} />
      <Button type="submit" className={(account ? !account.isBanned : decision === 'remove') ? 'danger-button' : ''} disabled={busy}>{busy ? 'Saving…' : 'Confirm action'}</Button>
      <Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
    </Form>
  </Modal>;
}

function ReportDetail({report, onAction}) {
  return <>
    <p className="desk-kicker">{report.targetType} report · {report.status}</p><h2>{report.reason}</h2>
    <blockquote className="desk-quote">{report.excerpt}</blockquote>
    {report.recipeId && <Link className="desk-link" to={'/recipes/' + report.recipeId}>{report.recipeTitle || 'Open recipe'} →</Link>}
    {report.author && <Link className="small" to={'/admin?view=users&q=' + encodeURIComponent(report.author.username) + '&id=' + report.author.id}>Posted by @{report.author.username} · Manage account</Link>}
    <div><h3 className="desk-kicker">Reporter’s explanation</h3><p>{report.details || 'No additional details.'}</p>
      <p className="small muted">{report.reporter?.displayName || 'Deleted account'} · {when(report.createdAt)}</p></div>
    {!report.contentExists && <p className="small muted">This content has already been removed.</p>}
    {report.resolvedAt && <p className="small">Resolved by {report.moderatorName || 'Deleted account'} · {when(report.resolvedAt)}{report.moderatorNote && <><br />{report.moderatorNote}</>}</p>}
    {report.status === 'open' && <div className="row-actions">
      <Button variant="secondary" onClick={() => onAction({report, decision: 'dismiss'})}>Dismiss report</Button>
      <Button className="danger-button" onClick={() => onAction({report, decision: 'remove'})}>{report.contentExists ? 'Remove ' + report.targetType : 'Resolve as removed'}</Button>
    </div>}
  </>;
}

function Records({accounts, admin}) {
  const [params, setParams] = useSearchParams();
  const [action, setAction] = useState(null);
  const [message, setMessage] = useState('');
  const [revision, setRevision] = useState(0);
  const detail = useRef(null);
  const id = params.get('id');
  const status = params.get('status') || 'open';
  const q = params.get('q') || '';
  const page = params.get('page') || '1';
  const view = accounts ? 'users' : 'reports';
  const result = useResource('/admin/' + view + '?' + new URLSearchParams({page, ...(accounts ? {q} : {status})}));
  const selected = result.data?.items.find(item => item.id === id);
  useEffect(() => {if (selected) detail.current?.focus();}, [selected]);
  function update(values) {
    setMessage('');
    setParams({view, ...(accounts ? {q} : {status}), ...values});
  }
  return <>
    {accounts ? <form className="browse-search" onSubmit={e => {e.preventDefault(); update({q: new FormData(e.currentTarget).get('q').trim()});}}>
      <label className="sr-only" htmlFor="desk-search">Search accounts</label>
      <input id="desk-search" key={q} name="q" type="search" placeholder="Username or display name" defaultValue={q} maxLength={100} />
      <Button variant="secondary" type="submit">Search accounts</Button>
    </form> : <label className="field max-w-xs">Report status<select value={status} onChange={e => update({status: e.target.value})}>
      <option value="open">Open</option><option value="dismissed">Dismissed</option><option value="removed">Removed</option><option value="all">All reports</option>
    </select></label>}
    {message && <p role="status">{message}</p>}
    {result.loading ? <Pending /> : result.error ? <ErrorState error={result.error} retry={result.reload} /> : <>
      <div className="desk-columns"><section aria-label={accounts ? 'Matching accounts' : 'Report list'}>
        {!result.data.items.length && <p>{accounts ? 'No matching accounts.' : 'No reports in this view.'}</p>}
        {result.data.items.map(item => <button type="button" key={item.id} className="desk-record" aria-pressed={selected?.id === item.id}
          onClick={() => update({page, id: item.id})}>
          <strong>{accounts ? '@' + item.username : item.reason + ' · ' + item.targetType}</strong>
          <span className="small muted line-clamp-2">{accounts ? item.displayName + ' · ' + (item.isBanned ? 'Banned' : 'Active') : item.excerpt}</span>
        </button>)}
        <Pager data={result.data} onPage={p => update({page: p})} />
      </section>
      {selected && <section ref={detail} tabIndex={-1} className="desk-detail" aria-label={accounts ? 'Account details' : 'Report evidence'}>
        {accounts ? <><p className="desk-kicker">{selected.role} · {selected.isBanned ? 'Banned' : 'Active'}</p>
          <h2>{selected.displayName}</h2><Link className="desk-link" to={'/cooks/' + selected.id}>@{selected.username} · Public profile →</Link>
          {selected.bio && <p>{selected.bio}</p>}
          <Button variant="secondary" disabled={selected.id === admin.id} onClick={() => setAction({account: selected})}>{selected.isBanned ? 'Unban account' : 'Ban account'}</Button>
          <h3>Account history</h3><History key={selected.id + '-' + revision} userId={selected.id} />
        </> : <ReportDetail report={selected} onAction={setAction} />}
      </section>}</div>
    </>}
    {action && <ActionDialog action={action} onClose={() => setAction(null)} onSaved={() => {
      setAction(null); setRevision(n => n + 1); setMessage(accounts ? 'Account status updated.' : 'Report resolved.'); result.reload();
    }} />}
  </>;
}

export default function Admin({login = false}) {
  const session = useResource('/admin/me');
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const admin = session.data;
  const view = Object.hasOwn(sections, params.get('view')) ? params.get('view') : 'overview';
  useLayoutEffect(() => {
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    document.getElementById('desk-main')?.focus({preventScroll: true});
  }, [location.pathname, view]);
  useEffect(() => {
    const refresh = () => session.reload();
    window.addEventListener('ulamify:desk-unauthorized', refresh);
    return () => window.removeEventListener('ulamify:desk-unauthorized', refresh);
  }, [session.reload]);
  async function signOut() {
    try {await send('/admin/logout', 'POST'); session.reload(); navigate('/admin/login', {replace: true});}
    catch (err) {setError(err);}
  }
  // Only the desk query string can be restored after signing in.
  const requested = params.get('return') || '';
  const destination = '/admin' + (requested.startsWith('?') ? requested : '');
  if (!session.loading && !session.error) {
    if (!admin && !login) return <Navigate replace to={'/admin/login' + (location.search ? '?return=' + encodeURIComponent(location.search) : '')} />;
    if (admin && login) return <Navigate replace to={destination} />;
  }
  return <div className="desk-shell">
    <a href="#desk-main" className="skip-link">Skip to content</a>
    <header className="desk-mast"><div className="desk-inner desk-top">
      <Link className="desk-brand" to="/admin"><span className="wordmark">ulamify.</span><span>Moderation Desk</span></Link>
      <div className="desk-tools">{admin && <span><strong>{admin.displayName}</strong> · Administrator</span>}
        <Link to="/">View public site ↗</Link>{admin && <button type="button" onClick={signOut}>Sign out</button>}</div>
    </div>
    {admin && <nav className="desk-inner desk-nav" aria-label="Desk navigation">{Object.entries(sections).map(([key, label]) =>
      <Link key={key} aria-current={key === view ? 'page' : undefined} to={key === 'overview' ? '/admin' : '/admin?view=' + key}>{label}</Link>)}</nav>}
    </header>
    <main id="desk-main" tabIndex={-1} className={login ? 'desk-login-main' : 'desk-inner desk-body'}>
      <FormError error={error} />
      {session.error ? <ErrorState error={session.error} retry={session.reload} /> : session.loading ? <Pending /> : login ? <SignIn onSuccess={session.reload} /> : <>
        <h1>{view === 'history' ? 'Decision history' : sections[view]}</h1>
        {view === 'overview' ? <Overview /> : view === 'history' ? <History /> : <Records key={view} accounts={view === 'users'} admin={admin} />}
      </>}
    </main>
  </div>;
}
