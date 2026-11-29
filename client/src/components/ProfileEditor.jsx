import {translateUi} from '../lib/messages';
import { useState } from 'react';
import { useAuth } from '../context/AppContext';
import {useLanguage} from '../context/LanguageContext';
import { Button, Form, FormError, InputField, Modal } from './ui';
import {setupWords} from '../lib/setupLanguage';

export function ProfileEditor({cook, onSaved}) {
  const {user, updateProfile} = useAuth();
  const {language} = useLanguage(); const fil = language === 'fil';
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  if (user?.id !== cook.id) return null;
  const close = () => {if (!busy) setOpen(false);};
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const input = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    try {await updateProfile(input); setOpen(false); onSaved();}
    catch (error) {setError(error);}
    finally {setBusy(false);}
  }
  return <>
    <Button variant="secondary" onClick={() => {setError(null); setOpen(true);}}>{translateUi("Edit profile", language)}</Button>
    <Button to="/preferences" variant="ghost">{setupWords[language].settings}</Button>
    {open && <Modal title={translateUi("Edit your profile", language)} onClose={close}><Form error={error} onError={setError} className="stack-form" onSubmit={submit}>
      <InputField label={translateUi("Display name", language)} name="displayName" defaultValue={cook.displayName} minLength={2} maxLength={60} required disabled={busy} />
      <InputField label={translateUi("Location", language)} name="location" defaultValue={cook.location} maxLength={100} disabled={busy} />
      <InputField label={translateUi("About your kitchen", language)} name="bio" defaultValue={cook.bio} multiline maxLength={500} disabled={busy} />
      <FormError error={error} /><Button type="submit" disabled={busy}>{busy ? (translateUi("Saving…", language)) : (translateUi("Save profile", language))}</Button>
      <Button variant="ghost" onClick={close} disabled={busy}>{translateUi("Cancel", language)}</Button>
    </Form></Modal>}
  </>;
}
