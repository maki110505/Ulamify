import { useState } from 'react';
import { useAuth } from '../context/AppContext';
import {useLanguage} from '../context/LanguageContext';
import { Button, Form, FormError, InputField, Modal } from './ui';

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
    <Button variant="secondary" onClick={() => {setError(null); setOpen(true);}}>{fil ? 'Baguhin ang profile' : 'Edit profile'}</Button>
    {open && <Modal title={fil ? "Baguhin ang profile mo" : "Edit your profile"} onClose={close}><Form error={error} onError={setError} className="stack-form" onSubmit={submit}>
      <InputField label={fil ? "Pangalan" : "Display name"} name="displayName" defaultValue={cook.displayName} minLength={2} maxLength={60} required disabled={busy} />
      <InputField label={fil ? "Lokasyon" : "Location"} name="location" defaultValue={cook.location} maxLength={100} disabled={busy} />
      <InputField label={fil ? "Tungkol sa kusina mo" : "About your kitchen"} name="bio" defaultValue={cook.bio} multiline maxLength={500} disabled={busy} />
      <FormError error={error} /><Button type="submit" disabled={busy}>{busy ? (fil ? 'Sine-save…' : 'Saving…') : (fil ? 'I-save ang profile' : 'Save profile')}</Button>
      <Button variant="ghost" onClick={close} disabled={busy}>{fil ? 'Kanselahin' : 'Cancel'}</Button>
    </Form></Modal>}
  </>;
}
