import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import {useLanguage} from '../context/LanguageContext';
import { send } from '../lib/api';
import { ReportButton } from './ReportButton';
import { Button, Form, FormError, FieldError, fieldError, InputField, Modal } from './ui';

export function RecipeReviews({recipe, onChanged}) {
  const {user} = useAuth();
  const {language} = useLanguage();
  const t = (en, fil) => language === 'fil' ? fil : en;
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState(null);
  const [selected, setSelected] = useState(null);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const ownReview = recipe.reviews.find(review => review.userId === user?.id);

  function open(nextMode, review = null) {
    if (!user) {navigate('/login?next=' + encodeURIComponent(location.pathname)); return;}
    setSelected(review);
    setRating(review?.rating || 5);
    setText(review?.text || '');
    setError(null);
    setMode(nextMode);
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'delete') {
        const reason = new FormData(event.currentTarget).get('reason');
        await send('/reviews/' + selected.id, 'DELETE', reason ? {reason} : undefined);
      }
      else if (mode === 'edit') await send('/reviews/' + selected.id, 'PUT', {rating, text});
      else await send('/recipes/' + recipe.id + '/reviews', 'POST', {rating, text});
      setMode(null);
      onChanged();
    } catch (error) {setError(error);}
    finally {setBusy(false);}
  }
  const close = () => {if (!busy) setMode(null);};
  return <>
    <h2>{t("Cooked it? Tell us your version.", "Naluto mo na? Ibahagi ang karanasan mo.")}</h2>
    <p className="muted" aria-live="polite">{recipe.ratingCount
      ? language === 'fil' ? `${recipe.rating.toFixed(1)} sa 5 · ${recipe.ratingCount} review mula sa komunidad` : `${recipe.rating.toFixed(1)} out of 5 · ${recipe.ratingCount} community reviews`
      : t('Be the first to share your experience.', 'Maunang magbahagi ng karanasan.')}</p>
    {user?.id === recipe.authorId
      ? <p className="small muted">{t("You posted this recipe. Other cooks can share their reviews here.", "Ikaw ang nagbahagi ng recipe na ito. Maaaring magbahagi ng review ang ibang kusinero.")}</p>
      : !ownReview && <Button onClick={() => open('create')}>{t("Write a review", "Sumulat ng review")}</Button>}
    {recipe.reviews.map(review => <article className="review" key={review.id}>
      <p><Link to={'/cooks/' + review.author.id}>{review.author.displayName}</Link> · {review.rating} / 5</p>
      <p className="muted">{review.text}</p>
      <div className="row-actions">
        {review.userId === user?.id && <Button variant="ghost" onClick={() => open('edit', review)}>{t("Edit review", "Baguhin ang review")}</Button>}
        {(review.userId === user?.id || user?.role === 'admin') &&
          <Button variant="ghost" onClick={() => open('delete', review)}>{t("Delete review", "Burahin ang review")}</Button>}
        <ReportButton type="review" id={review.id} title={review.text} />
      </div>
    </article>)}
    <p className="small muted trust-note">{t("Trusted means at least 5 ratings and an average of 4.0+. Check quantities and cooking instructions before preparing a recipe.", "Ang Trusted ay may hindi bababa sa 5 rating at average na 4.0 o mas mataas. Suriin ang dami at tagubilin bago magluto.")}</p>
    {mode && <Modal title={mode === 'delete' ? t('Delete this review?', 'Burahin ang review na ito?') : mode === 'edit' ? t('Edit your review', 'Baguhin ang review mo') : t('How did it turn out?', 'Kumusta ang kinalabasan?')} onClose={close}>
      <Form error={error} onError={setError} className="stack-form" onSubmit={submit}>
        <p className="muted">{recipe.title}</p>
        {mode === 'delete' ? <><p>{t("The review and rating will be removed. The recipe’s average and Trusted badge will update.", "Aalisin ang review at rating. Magbabago ang average at Trusted badge ng recipe.")}</p>
          {selected.userId !== user?.id && <InputField label={t("Reason for removal", "Dahilan ng pagtanggal")} name="reason" multiline required maxLength={1000} />}</> : <>
          <fieldset className="rating-field" disabled={busy} aria-invalid={!!fieldError(error, 'rating')} aria-describedby={fieldError(error, 'rating') ? 'review-rating-error' : undefined}><legend>{t("Your rating", "Rating mo")}</legend><div>
            {[1, 2, 3, 4, 5].map(value => <label className={rating === value ? 'is-selected' : ''} key={value}>
              <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} />
              <span>{value}</span><span className="sr-only">{t(" out of 5", " sa 5")}</span>
            </label>)}
          </div><FieldError name="rating" id="review-rating-error" /></fieldset>
          <InputField label={t("Your review", "Review mo")} name="text" multiline required minLength={5} maxLength={2000}
            value={text} onChange={e => setText(e.target.value)} disabled={busy}
            placeholder={t("What worked? What did you make your own?", "Ano ang naging maganda? Ano ang ginawa mong kakaiba?")} />
          <p className="small muted">{t("One review per recipe. Share your experience respectfully.", "Isang review bawat recipe. Ibahagi ang karanasan nang may paggalang.")}</p>
        </>}
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? t('Saving…', 'Sine-save…') : mode === 'delete' ? t('Confirm deletion', 'Kumpirmahin ang pagbura') : mode === 'edit' ? t('Save review', 'I-save ang review') : t('Post review →', 'I-post ang review →')}</Button>
        <Button variant="ghost" onClick={close} disabled={busy}>{t("Cancel", "Kanselahin")}</Button>
      </Form>
    </Modal>}
  </>;
}
