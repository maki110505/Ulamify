import {translateUi} from '../lib/messages';
import { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {useLanguage} from '../context/LanguageContext';
import {translateMessage, validityMessage, fieldMessage, messageLanguage, fieldMessageLanguage} from '../lib/formLanguage';

// Local counterparts of the Figma Button and InputField. The referenced
// community-library "primitives" package is not part of this repository.
export function Button({to, variant = 'primary', className = '', children, ...props}) {
  const classes = `button button--${variant} ${className}`;
  return to ? <Link className={classes} to={to} {...props}>{children}</Link> : <button type="button" className={classes} {...props}>{children}</button>;
}
const FormErrors = createContext(null);
export const fieldError = (error, name, language = 'en') => error?.fields?.filter(field => field.path === name).map(field => fieldMessage(field, language)).join(' ');
export function FieldError({name, id}) {const error = useContext(FormErrors); const {language} = useLanguage(); const message = fieldError(error, name, language); return message ? <small className="field-error" lang={fieldMessageLanguage(error?.fields?.find(field => field.path === name), language)} id={id}>{translateMessage(message, language)}</small> : null;}
export function Form({error, onError, onSubmit, children, ...props}) {
  const id = useId();
  const {language} = useLanguage();
  function submit(event) {
    const fields = [];
    for (const [index, element] of Array.from(event.currentTarget.elements).entries()) {
      if (!element.willValidate || element.validity.valid) continue;
      if (!element.id) element.id = `${id}-field-${index}`;
      const path = element.name || element.id;
      if (!fields.some(field => field.path === path)) fields.push({path, id: element.id, message: validityMessage(element, 'en'), messages: {en: validityMessage(element, 'en'), fil: validityMessage(element, 'fil')}});
    }
    if (fields.length) {
      event.preventDefault();
      const problem = Object.assign(new Error('Please check the following fields.'), {fields});
      if (onError) onError(problem); else event.currentTarget.reportValidity();
      return;
    }
    onSubmit?.(event);
  }
  return <FormErrors.Provider value={error}><form {...props} noValidate onSubmit={submit}>{children}</form></FormErrors.Provider>;
}
export function InputField({label, error: suppliedError, help, className = '', multiline = false, id: providedId, 'aria-describedby': describedBy, ...props}) {
  const errors = useContext(FormErrors);
  const {language} = useLanguage();
  const error = suppliedError || fieldError(errors, props.name, language);
  const generatedId = useId(); const id = providedId || generatedId; const Component = multiline ? 'textarea' : 'input';
  const description = [describedBy, help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return <div className={`field ${className}`}><label htmlFor={id}>{label}</label><Component id={id} aria-invalid={error ? true : undefined} aria-describedby={description} {...props} />{help && <small id={`${id}-help`} className="muted">{help}</small>}{error && <small id={`${id}-error`} lang={suppliedError ? messageLanguage(suppliedError, language) : fieldMessageLanguage(errors?.fields?.find(field => field.path === props.name), language)} className="field-error">{translateMessage(error, language)}</small>}</div>;
}
export function Heading({eyebrow, title, description}) {return <header className="page-heading">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{description && <p className="muted">{description}</p>}</header>;}
export function Notice({title, children, action, error = false}) {return <div className={`notice ${error ? 'notice--error' : ''}`} role={error ? 'alert' : 'status'}>{title && <h2>{title}</h2>}{children && <p>{children}</p>}{action}</div>;}
export function Loading() {
  const {language} = useLanguage();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), 200);
    return () => window.clearTimeout(timer);
  }, []);
  return <div className={visible ? 'loading' : 'loading invisible'} role="status" lang={language} aria-label={translateUi("Loading recipes", language)}>
    <p className="muted">{translateUi("Finding something good…", language)}</p>
    {[0, 1, 2].map(i => <div className="skeleton-row" key={i}><span /><div><span /><span /><span /></div></div>)}
  </div>;
}
export function ErrorState({error, retry}) {
  const {language} = useLanguage(); const fil = language === 'fil';
  return <Notice error title={error.status === 404 ? (translateUi("This recipe is no longer here.", language)) : (translateUi("We couldn’t load this just yet.", language))} action={retry ? <Button onClick={retry}>{translateUi("Try again", language)}</Button> : <Button to="/browse">{translateUi("Browse recipes →", language)}</Button>}><span lang={messageLanguage(error.message, language)}>{translateMessage(error.message, language)}</span></Notice>;
}
export function FormError({error}) {
  const ref = useRef(null); const id = useId(); const [entries, setEntries] = useState([]);
  const previousError = useRef(null);
  const {language} = useLanguage();
  useEffect(() => {
    if (!error || !ref.current) {setEntries([]); previousError.current = null; return;}
    const form = ref.current.closest('form');
    const controls = Array.from(form?.elements || []);
    setEntries((error.fields || []).map((field, index) => {
      const target = controls.find(element => element.name === field.path || element.id === field.id) ||
        Array.from(form?.querySelectorAll('[data-field-path]') || []).find(element => field.path.startsWith(element.dataset.fieldPath));
      if (target && !target.id) target.id = `${id}-target-${index}`;
      const label = target?.labels?.[0]?.textContent || target?.querySelector('legend')?.textContent || field.path;
      const row = /^(ingredients|steps)\.(\d+)\./.exec(field.path);
      return {...field, target, label: row ? `${row[1] === 'steps' ? (translateUi("Step", language)) : (translateUi("Ingredient", language))} ${Number(row[2]) + 1}: ${label}` : label};
    }));
    // Updating the wording must not steal focus from the language selector.
    const shouldFocus = previousError.current !== error;
    previousError.current = error;
    const frame = shouldFocus ? requestAnimationFrame(() => ref.current?.focus()) : null;
    return () => cancelAnimationFrame(frame);
  }, [error, id, language]);
  return error ? <div className="form-error" role="alert" tabIndex={-1} ref={ref} aria-labelledby={id}><p id={id} lang={messageLanguage(error.message, language)}>{translateMessage(error.message, language)}</p>{entries.length > 0 && <ul>{entries.map((field, i) => <li key={i} lang={fieldMessageLanguage(field, language)}>{field.target ? <a href={'#' + field.target.id} onClick={event => {event.preventDefault(); field.target.focus(); field.target.scrollIntoView({block: 'center', behavior: 'instant'});}}>{field.label}: {fieldMessage(field, language)}</a> : <>{field.label}: {fieldMessage(field, language)}</>}</li>)}</ul>}</div> : null;
}
export function Modal({title, children, onClose, className = ''}) {
  const {language} = useLanguage();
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
  return <dialog className={`modal ${className}`} ref={ref} aria-labelledby={id} onCancel={event => {event.preventDefault(); onClose();}} onClick={event => {if (event.target === event.currentTarget) onClose();}}><div className="modal-heading"><h2 id={id}>{title}</h2><Button variant="ghost" className="icon-button" aria-label={translateUi("Close dialog", language)} onClick={onClose}>×</Button></div>{children}</dialog>;
}
