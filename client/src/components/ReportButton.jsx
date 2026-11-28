import {translateUi} from '../lib/messages';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import {useLanguage} from '../context/LanguageContext';
import { send } from '../lib/api';
import { Button, Form, FormError, FieldError, fieldError, InputField, Modal } from './ui';

export function ReportButton({type, id, title}) {
  const {user, ready} = useAuth();
  const {language} = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);
  function show() {
    if (!user) {navigate('/login?next=' + encodeURIComponent(location.pathname)); return;}
    setError(null);
    setOpen(true);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const input = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {
      await send('/' + (type === 'recipe' ? 'recipes' : 'reviews') + '/' + id + '/reports', 'POST', input);
      setSent(true);
      setOpen(false);
    } catch (error) {setError(error);}
    finally {setBusy(false);}
  }
  const close = () => {if (!busy) setOpen(false);};
  return <>
    {sent ? <p className="small muted" role="status">{translateUi("Your report has been sent to the moderators.", language)}</p>
      : <Button variant="ghost" className="text-button" disabled={!ready} onClick={show}>{type === 'recipe' ? translateUi("Report this recipe", language) : translateUi("Report review", language)}</Button>}
    {open && <Modal title={type === 'recipe' ? translateUi("Report this recipe", language) : translateUi("Report review", language)} onClose={close}>
      <Form error={error} onError={setError} className="stack-form" onSubmit={submit}>
        <p className="muted" lang="">{title}</p>
        <div className="field"><label htmlFor={'reason-' + id}>{translateUi("Reason", language)}</label>
          <select name="reason" id={'reason-' + id} required disabled={busy} aria-invalid={!!fieldError(error, 'reason')} aria-describedby={fieldError(error, 'reason') ? 'reason-error-' + id : undefined}>
            <option value="">{translateUi("Choose a reason", language)}</option>
            {['Spam', 'Image ownership', 'Harassment', 'Other'].map(reason => <option key={reason} value={reason}>{translateUi(reason, language)}</option>)}
          </select><FieldError name="reason" id={'reason-error-' + id} />
        </div>
        <InputField label={translateUi("Tell us more (optional)", language)} name="details" multiline maxLength={2000} disabled={busy} />
        <p className="small muted">{translateUi("Your identity is not shown publicly.", language)}</p>
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? translateUi("Sending…", language) : translateUi("Submit report", language)}</Button>
        <Button variant="ghost" onClick={close} disabled={busy}>{translateUi("Cancel", language)}</Button>
      </Form>
    </Modal>}
  </>;
}
