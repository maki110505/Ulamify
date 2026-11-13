import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

// Local counterparts of the Figma Button and InputField. The referenced
// community-library "primitives" package is not part of this repository.
export function Button({to, variant = 'primary', className = '', children, ...props}) {
  const classes = `button button--${variant} ${className}`;
  return to ? <Link className={classes} to={to} {...props}>{children}</Link> : <button type="button" className={classes} {...props}>{children}</button>;
}
export function InputField({label, error, help, className = '', multiline = false, id: providedId, ...props}) {
  const generatedId = useId(); const id = providedId || generatedId; const Component = multiline ? 'textarea' : 'input';
  return <div className={`field ${className}`}><label htmlFor={id}>{label}</label><Component id={id} aria-invalid={error ? true : undefined} aria-describedby={error || help ? `${id}-help` : undefined} {...props} />{(error || help) && <small id={`${id}-help`} className={error ? 'field-error' : 'muted'}>{error || help}</small>}</div>;
}
export function Heading({eyebrow, title, description}) {return <header className="page-heading">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description && <p className="muted">{description}</p>}</header>;}
export function Notice({title, children, action, error = false}) {return <div className={`notice ${error ? 'notice--error' : ''}`} role={error ? 'alert' : 'status'}>{title && <h2>{title}</h2>}{children && <p>{children}</p>}{action}</div>;}
export function Loading() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 200);
    return () => window.clearTimeout(timer);
  }, []);
  return <div className={visible ? 'loading' : 'loading invisible'} role="status" aria-label="Loading recipes">
    <p className="muted">Finding something good…</p>
    {[0, 1, 2].map(i => <div className="skeleton-row" key={i}><span /><div><span /><span /><span /></div></div>)}
  </div>;
}
export function ErrorState({error, retry}) {return <Notice error title={error.status === 404 ? 'This recipe is no longer here.' : 'We couldn’t load this just yet.'} action={retry ? <Button onClick={retry}>Try again</Button> : <Button to="/browse">Browse recipes →</Button>}>{error.message}</Notice>;}
export function FormError({error}) {return error ? <div className="form-error" role="alert"><p>{error.message}</p>{error.fields?.length > 0 && <ul>{error.fields.map((field, i) => <li key={i}>{field.path}: {field.message}</li>)}</ul>}</div> : null;}
export function Modal({title, children, onClose, className = ''}) {
  const ref = useRef(null); const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      const restoreFocus = document.activeElement === document.body || dialog.contains(document.activeElement);
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (restoreFocus && previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({preventScroll: true});
    };
  }, []);
  return <dialog className={`modal ${className}`} ref={ref} aria-labelledby={id} onCancel={event => {event.preventDefault(); onClose();}} onClick={event => {if (event.target === event.currentTarget) onClose();}}><div className="modal-heading"><h2 id={id}>{title}</h2><Button variant="ghost" className="icon-button" aria-label="Close dialog" onClick={onClose}>×</Button></div>{children}</dialog>;
}
