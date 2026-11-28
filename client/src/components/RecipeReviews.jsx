import {translateUi} from '../lib/messages';
import {formatRating} from '../lib/locale';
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
    <h2>{translateUi("Cooked it? Tell us your version.", language)}</h2>
    <p className="muted" aria-live="polite">{recipe.ratingCount
      ? translateUi("{rating} out of 5 · {count} community reviews", language, {rating: formatRating(recipe.rating, language), count: recipe.ratingCount})
      : translateUi("Be the first to share your experience.", language)}</p>
    {user?.id === recipe.authorId
      ? <p className="small muted">{translateUi("You posted this recipe. Other cooks can share their reviews here.", language)}</p>
      : !ownReview && <Button onClick={() => open('create')}>{translateUi("Write a review", language)}</Button>}
    {recipe.reviews.map(review => <article className="review" key={review.id}>
      <p><Link to={'/cooks/' + review.author.id}>{review.author.displayName}</Link> · {review.rating} / 5</p>
      <p className="muted" lang="">{review.text}</p>
      <div className="row-actions">
        {review.userId === user?.id && <Button variant="ghost" onClick={() => open('edit', review)}>{translateUi("Edit review", language)}</Button>}
        {(review.userId === user?.id || user?.role === 'admin') &&
          <Button variant="ghost" onClick={() => open('delete', review)}>{translateUi("Delete review", language)}</Button>}
        <ReportButton type="review" id={review.id} title={review.text} />
      </div>
    </article>)}
    <p className="small muted trust-note">{translateUi("Trusted means at least 5 ratings and an average of 4.0+. Check quantities and cooking instructions before preparing a recipe.", language)}</p>
    {mode && <Modal title={mode === 'delete' ? translateUi("Delete this review?", language) : mode === 'edit' ? translateUi("Edit your review", language) : translateUi("How did it turn out?", language)} onClose={close}>
      <Form error={error} onError={setError} className="stack-form" onSubmit={submit}>
        <p className="muted">{recipe.title}</p>
        {mode === 'delete' ? <><p>{translateUi("The review and rating will be removed. The recipe’s average and Trusted badge will update.", language)}</p>
          {selected.userId !== user?.id && <InputField label={translateUi("Reason for removal", language)} name="reason" multiline required maxLength={1000} />}</> : <>
          <fieldset className="rating-field" disabled={busy} aria-invalid={!!fieldError(error, 'rating')} aria-describedby={fieldError(error, 'rating') ? 'review-rating-error' : undefined}><legend>{translateUi("Your rating", language)}</legend><div>
            {[1, 2, 3, 4, 5].map(value => <label className={rating === value ? 'is-selected' : ''} key={value}>
              <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} />
              <span>{value}</span><span className="sr-only">{translateUi(" out of 5", language)}</span>
            </label>)}
          </div><FieldError name="rating" id="review-rating-error" /></fieldset>
          <InputField label={translateUi("Your review", language)} name="text" multiline required minLength={5} maxLength={2000}
            value={text} onChange={e => setText(e.target.value)} disabled={busy}
            placeholder={translateUi("What worked? What did you make your own?", language)} />
          <p className="small muted">{translateUi("One review per recipe. Share your experience respectfully.", language)}</p>
        </>}
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? translateUi("Saving…", language) : mode === 'delete' ? translateUi("Confirm deletion", language) : mode === 'edit' ? translateUi("Save review", language) : translateUi("Post review →", language)}</Button>
        <Button variant="ghost" onClick={close} disabled={busy}>{translateUi("Cancel", language)}</Button>
      </Form>
    </Modal>}
  </>;
}
