import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AppContext';
import { send } from '../lib/api';
import { ReportButton } from './ReportButton';
import { Button, Form, FormError, FieldError, fieldError, InputField, Modal } from './ui';

export function RecipeReviews({recipe, onChanged}) {
  const {user} = useAuth();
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
    <h2>Cooked it? Tell us your version.</h2>
    <p className="muted" aria-live="polite">{recipe.ratingCount
      ? `${recipe.rating.toFixed(1)} out of 5 · ${recipe.ratingCount} community reviews`
      : 'Be the first to share your experience.'}</p>
    {user?.id === recipe.authorId
      ? <p className="small muted">You posted this recipe. Other cooks can share their reviews here.</p>
      : !ownReview && <Button onClick={() => open('create')}>Write a review</Button>}
    {recipe.reviews.map(review => <article className="review" key={review.id}>
      <p><Link to={'/cooks/' + review.author.id}>{review.author.displayName}</Link> · {review.rating} / 5</p>
      <p className="muted">{review.text}</p>
      <div className="row-actions">
        {review.userId === user?.id && <Button variant="ghost" onClick={() => open('edit', review)}>Edit review</Button>}
        {(review.userId === user?.id || user?.role === 'admin') &&
          <Button variant="ghost" onClick={() => open('delete', review)}>Delete review</Button>}
        <ReportButton type="review" id={review.id} title={review.text} />
      </div>
    </article>)}
    <p className="small muted trust-note">Trusted means at least 5 ratings and an average of 4.0+. Check quantities and cooking instructions before preparing a recipe.</p>
    {mode && <Modal title={mode === 'delete' ? 'Delete this review?' : mode === 'edit' ? 'Edit your review' : 'How did it turn out?'} onClose={close}>
      <Form error={error} onError={setError} className="stack-form" onSubmit={submit}>
        <p className="muted">{recipe.title}</p>
        {mode === 'delete' ? <><p>The review and rating will be removed. The recipe’s average and Trusted badge will update.</p>
          {selected.userId !== user?.id && <InputField label="Reason for removal" name="reason" multiline required maxLength={1000} />}</> : <>
          <fieldset className="rating-field" disabled={busy} aria-invalid={!!fieldError(error, 'rating')} aria-describedby={fieldError(error, 'rating') ? 'review-rating-error' : undefined}><legend>Your rating</legend><div>
            {[1, 2, 3, 4, 5].map(value => <label className={rating === value ? 'is-selected' : ''} key={value}>
              <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} />
              <span>{value}</span><span className="sr-only"> out of 5</span>
            </label>)}
          </div><FieldError name="rating" id="review-rating-error" /></fieldset>
          <InputField label="Your review" name="text" multiline required minLength={5} maxLength={2000}
            value={text} onChange={e => setText(e.target.value)} disabled={busy}
            placeholder="What worked? What did you make your own?" />
          <p className="small muted">One review per recipe. Share your experience respectfully.</p>
        </>}
        <FormError error={error} />
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : mode === 'delete' ? 'Confirm deletion' : mode === 'edit' ? 'Save review' : 'Post review →'}</Button>
        <Button variant="ghost" onClick={close} disabled={busy}>Cancel</Button>
      </Form>
    </Modal>}
  </>;
}
