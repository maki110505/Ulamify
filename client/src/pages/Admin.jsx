import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { useResource } from '../hooks/useResource';
import { send } from '../lib/api';
import { Button, ErrorState, FormError, Heading, Loading, Modal, Notice, InputField } from '../components/ui';

function Workspace() {
  const {user} = useAuth();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'users' ? 'users' : 'reports';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const status = params.get('status') || 'open';
  const q = params.get('q') || '';
  const query = new URLSearchParams({page, ...(view === 'users' ? {q} : {status})});
  const result = useResource('/admin/' + view + '?' + query);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');
  function choose(action) {setSelected({...action, view}); setError(null);}
  function close() {if (!busy) setSelected(null);}
  async function act(event) {
    event.preventDefault();
    if (busy) return;
    const note = new FormData(event.currentTarget).get('note') || '';
    setBusy(true);
    setError(null);
    try {
      if (view === 'users') await send('/admin/users/' + selected.user.id + '/ban', 'PATCH', {isBanned: !selected.user.isBanned});
      else await send('/admin/reports/' + selected.report.id, 'PATCH', {decision: selected.decision, note});
      setMessage(view === 'users' ? 'Account status updated.' : 'Report resolved.');
      setSelected(null);
      result.reload();
    } catch (error) {setError(error);}
    finally {setBusy(false);}
  }
  function change(values) {setParams({...Object.fromEntries(params), ...values, page: '1'});}
  return <div className="section admin-page">
    <Heading eyebrow="Administration" title="Keep the kitchen welcoming." description="Review reported content and manage community accounts." />
    <nav className="collection-tabs" aria-label="Administration">
      <Button variant={view === 'reports' ? 'primary' : 'ghost'} onClick={() => setParams({view: 'reports'})} aria-pressed={view === 'reports'}>Reports</Button>
      <Button variant={view === 'users' ? 'primary' : 'ghost'} onClick={() => setParams({view: 'users'})} aria-pressed={view === 'users'}>Accounts</Button>
    </nav>
    {view === 'reports' ? <div className="field admin-filter"><label htmlFor="report-status">Report status</label>
      <select id="report-status" value={status} onChange={e => change({status: e.target.value})}>
        <option value="open">Open</option><option value="dismissed">Dismissed</option><option value="removed">Removed</option><option value="all">All reports</option>
      </select></div> : <form className="browse-search" onSubmit={event => {event.preventDefault(); change({q: new FormData(event.currentTarget).get('q').trim()});}}>
        <label className="sr-only" htmlFor="admin-search">Search accounts</label>
        <input key={q} id="admin-search" name="q" placeholder="Username or display name" defaultValue={q} maxLength={100} />
        <Button type="submit" variant="secondary">Search accounts</Button>
      </form>}
    {message && <p role="status">{message}</p>}
    {result.loading ? <Loading /> : result.error ? <ErrorState error={result.error} retry={result.reload} />
      : !result.data.items.length ? <Notice title={view === 'reports' ? 'No reports in this view.' : 'No matching accounts.'} />
      : <div className="moderation-list">{view === 'reports' ? result.data.items.map(report => <article className="moderation-row" key={report.id}>
        <div><p className="eyebrow">{report.targetType} · {report.status}</p><h2>{report.reason}</h2>
          <blockquote>{report.excerpt}</blockquote>{report.details && <p>{report.details}</p>}
          <p className="small muted">Reported by {report.reporter?.displayName || 'Deleted account'} · {new Date(report.createdAt).toLocaleString()}</p>
          {report.author && <p className="small">Posted by <Link to={'/cooks/' + report.author.id}>{report.author.displayName}</Link> · <Link to={'/admin?view=users&q=' + encodeURIComponent(report.author.username)}>Manage account</Link></p>}
          {!report.contentExists && <p className="small muted">This content has already been removed.</p>}
          {report.contentExists && report.recipeId && <p className="small"><Link to={'/recipes/' + report.recipeId}>Open recipe</Link></p>}
          {report.resolvedAt && <p className="small muted">Resolved by {report.moderatorName || 'Deleted account'} · {new Date(report.resolvedAt).toLocaleString()}</p>}
          {report.moderatorNote && <p className="small">Moderator note — {report.moderatorNote}</p>}
        </div><div className="row-actions">{report.status === 'open' && <>
          <Button variant="secondary" onClick={() => choose({report, decision: 'dismiss'})}>Dismiss report</Button>
          <Button className="danger-button" onClick={() => choose({report, decision: 'remove'})}>Remove content</Button>
        </>}</div>
      </article>) : result.data.items.map(account => <article className="moderation-row" key={account.id}>
        <div><h2><Link to={'/cooks/' + account.id}>{account.displayName}</Link></h2>
          <p>@{account.username} · {account.role} · {account.isBanned ? 'Banned' : 'Active'}</p></div>
        <Button variant="secondary" disabled={account.id === user.id} onClick={() => choose({user: account})}>{account.isBanned ? 'Unban account' : 'Ban account'}</Button>
      </article>)}</div>}
    {result.data && result.data.total > 20 && <nav className="row-actions" aria-label="Pagination">
      <Button variant="secondary" disabled={page <= 1} onClick={() => setParams({...Object.fromEntries(params), page: String(page - 1)})}>Previous</Button>
      <span>Page {page} of {Math.ceil(result.data.total / 20)}</span>
      <Button variant="secondary" disabled={page * 20 >= result.data.total} onClick={() => setParams({...Object.fromEntries(params), page: String(page + 1)})}>Next</Button>
    </nav>}
    {selected?.view === view && <Modal title={view === 'users' ? selected.user.isBanned ? 'Unban this account?' : 'Ban this account?' : selected.decision === 'remove' ? 'Remove reported content?' : 'Dismiss this report?'} onClose={close}>
      <form className="stack-form" onSubmit={act}>
        <p>{view === 'users' ? '@' + selected.user.username : selected.report.excerpt}</p>
        {view === 'users' ? <p>{selected.user.isBanned ? 'The member will be able to log in again.' : 'The member will be signed out and blocked from logging in. Their existing content stays available for moderation.'}</p>
          : <><p>{selected.decision === 'remove' ? 'The content will be deleted. The report and this decision will remain in the moderation history.' : 'The content will remain available.'}</p>
            <InputField label="Moderator note (optional)" name="note" multiline maxLength={1000} disabled={busy} /></>}
        <FormError error={error} /><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Confirm action'}</Button>
        <Button variant="ghost" onClick={close} disabled={busy}>Cancel</Button>
      </form>
    </Modal>}
  </div>;
}
export default function Admin() {
  const {user} = useAuth();
  return user?.role === 'admin' ? <Workspace /> : <div className="section"><Notice error title="Administrator access is required." action={<Button to="/">Back to Ulamify</Button>} /></div>;
}
