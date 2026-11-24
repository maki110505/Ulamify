import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import {useLanguage} from '../context/LanguageContext';
import { send } from '../lib/api';
import { Button, Form, FormError, FieldError, fieldError, InputField, Modal } from './ui';

export function ReportButton({type, id, title}) {
  const {user, ready} = useAuth();
  const {language} = useLanguage();
  const t = (en, fil) => language === 'fil' ? fil : en;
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
    {sent ? <p className="small muted" role="status">{t('Your report has been sent to the moderators.', 'Naipadala na ang ulat mo sa mga moderator.')}</p>
      : <Button variant="ghost" className="text-button" disabled={!ready} onClick={show}>{type === 'recipe' ? t('Report this recipe', 'Iulat ang recipe na ito') : t('Report review', 'Iulat ang review')}</Button>}
    {open && <Modal title={type === 'recipe' ? t('Report this recipe', 'Iulat ang recipe na ito') : t('Report review', 'Iulat ang review')} onClose={close}>
      <Form error={error} onError={setError} className="stack-form" onSubmit={submit}>
        <p className="muted">{title}</p>
        <div className="field"><label htmlFor={'reason-' + id}>{t('Reason', 'Dahilan')}</label>
          <select name="reason" id={'reason-' + id} required disabled={busy} aria-invalid={!!fieldError(error, 'reason')} aria-describedby={fieldError(error, 'reason') ? 'reason-error-' + id : undefined}>
            <option value="">{t('Choose a reason', 'Pumili ng dahilan')}</option>
            {[['Spam', 'Spam'], ['Image ownership', 'Pagmamay-ari ng larawan'], ['Harassment', 'Pananakit o panliligalig'], ['Other', 'Iba pa']].map(([reason, translated]) => <option key={reason} value={reason}>{t(reason, translated)}</option>)}
          </select><FieldError name="reason" id={'reason-error-' + id} />
        </div>
        <InputField label={t("Tell us more (optional)", "Magbigay ng detalye (opsyonal)")} name="details" multiline maxLength={2000} disabled={busy} />
        <p className="small muted">{t('Your identity is not shown publicly.', 'Hindi ipinapakita sa publiko ang iyong pagkakakilanlan.')}</p>
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? t('Sending…', 'Ipinapadala…') : t('Submit report', 'Ipadala ang ulat')}</Button>
        <Button variant="ghost" onClick={close} disabled={busy}>{t('Cancel', 'Kanselahin')}</Button>
      </Form>
    </Modal>}
  </>;
}
