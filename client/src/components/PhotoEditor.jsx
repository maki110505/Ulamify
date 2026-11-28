import {translateUi} from '../lib/messages';
import {useLanguage} from '../context/LanguageContext';
import {translateMessage} from '../lib/formLanguage';
import {useState} from 'react';
import {uploadPhoto, send} from '../lib/api';
import {RecipePhoto} from './RecipePhoto';
import {Button, FormError, InputField} from './ui';

export function PhotoEditor({image, photo, imageAlt, onChange, disabled, onBusy, contentLanguage}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');
  async function discard(id) {
    if (!id?.startsWith('upload_')) return;
    try {await send('/media/' + id, 'DELETE');}
    catch (err) {
      if (err.status !== 409) setMessage('Unused uploads are kept temporarily and can be cleaned up later.');
    }
  }
  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || disabled) return;
    setError(null);
    setMessage('');
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setError(new Error('Choose a JPEG, PNG or WebP photo up to 8 MB.'));
      return;
    }
    onBusy(true);
    try {
      const asset = await uploadPhoto(file);
      onChange({image: asset.id, photo: asset, imageAlt: ''});
      await discard(image);
      setMessage('Photo uploaded. Publish or save the recipe to attach it.');
    } catch (err) {setError(err);}
    finally {onBusy(false);}
  }
  async function remove() {
    onBusy(true);
    setError(null);
    await discard(image);
    onChange({image: null, photo: null, imageAlt: ''});
    onBusy(false);
  }
  return <div className="photo-editor">
    <RecipePhoto lang={imageAlt ? contentLanguage || "" : language} key={image} image={image} photo={photo} description={imageAlt} alt={translateUi("Recipe photo preview", language)} className="editor-cover" sizes="(max-width: 767px) 100vw, 65vw" />
    <InputField label={translateUi("Recipe photo (optional)", language)} error={error?.message} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={disabled}
      help={translateUi("Use your own JPEG, PNG or WebP, up to 8 MB and 16 megapixels. Minimum 128 pixels per side. Unattached draft uploads can be cleaned up after seven days. You can publish without a photo.", language)} />
    {image && <>
      <InputField label={translateUi("Photo description (optional)", language)} name="imageAlt" value={imageAlt || ''} onChange={e => onChange({imageAlt: e.target.value})} maxLength={300} disabled={disabled}
        help={translateUi("Describe visual details that help someone understand your dish.", language)} />
      <Button variant="ghost" onClick={remove} disabled={disabled}>{translateUi("Remove photo", language)}</Button>
    </>}
    <p className="small" role="status">{translateMessage(message, language)}</p>
    <FormError error={error} />
  </div>;
}

