import {useState} from 'react';
import {uploadPhoto, send} from '../lib/api';
import {RecipePhoto} from './RecipePhoto';
import {Button, FormError, InputField} from './ui';

export function PhotoEditor({image, photo, imageAlt, onChange, disabled, onBusy}) {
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
    <RecipePhoto key={image} image={image} photo={photo} description={imageAlt} alt="Recipe photo preview" className="editor-cover" sizes="(max-width: 767px) 100vw, 65vw" />
    <InputField label="Recipe photo (optional)" error={error?.message} type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} disabled={disabled}
      help="Use your own JPEG, PNG or WebP, up to 8 MB and 16 megapixels. Minimum 128 pixels per side. Unattached draft uploads can be cleaned up after seven days. You can publish without a photo." />
    {image && <>
      <InputField label="Photo description (optional)" name="imageAlt" value={imageAlt || ''} onChange={e => onChange({imageAlt: e.target.value})} maxLength={300} disabled={disabled}
        help="Describe visual details that help someone understand your dish." />
      <Button variant="ghost" onClick={remove} disabled={disabled}>Remove photo</Button>
    </>}
    <p className="small" role="status">{message}</p>
    <FormError error={error} />
  </div>;
}

