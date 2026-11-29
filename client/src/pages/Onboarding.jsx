import {useEffect, useRef, useState} from 'react';
import {Link, Navigate, useNavigate} from 'react-router-dom';
import {useAuth} from '../context/AppContext';
import {useText} from '../context/LanguageContext';
import {LanguagePicker} from '../components/LanguagePicker';
import {Button, ErrorState, FormError, Loading} from '../components/ui';
import {useResource} from '../hooks/useResource';
import {useDebouncedValue} from '../hooks/useDebouncedValue';
import {ingredientLabel} from '../lib/ingredientLabels';
import {setupWords, setupPreviewWords} from '../lib/setupLanguage';

function SetupForm({initial, editing, reload, savePreferences, preview = false}) {
  const {language, t} = useText(); const w = setupWords[language];
  const pw = setupPreviewWords[language]; const navigate = useNavigate();
  const [previewDone, setPreviewDone] = useState(false);
  const [choices, setChoices] = useState(initial.draft);
  const [step, setStep] = useState(editing && initial.status !== 'pending' ? 1 : initial.step);
  const [query, setQuery] = useState(''); const term = useDebouncedValue(query);
  const categories = useResource('/categories');
  const ingredients = useResource(step === 4 ? '/ingredients?q=' + encodeURIComponent(term.slice(0, 100)) : null);
  const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [saving, setSaving] = useState(false);
  const heading = useRef(null); const timer = useRef(null); const revision = useRef(initial.revision);
  const queue = useRef(Promise.resolve()); const alive = useRef(true); const terminal = useRef(false); const navigating = useRef(false);
  const lastSaved = useRef(JSON.stringify({choices: initial.draft, step: initial.step}));
  useEffect(() => {alive.current = true; return () => {alive.current = false; clearTimeout(timer.current);};}, []);
  useEffect(() => {
    heading.current?.focus({preventScroll: true});
    heading.current?.closest('section')?.scrollIntoView({block: 'start', behavior: 'instant'});
  }, [step]);
  function persist(action = 'draft', target = step) {
    const snapshot = {choices, step: target};
    const task = queue.current.catch(() => {}).then(async () => {
      if (!alive.current) throw new DOMException('Page closed', 'AbortError');
      setSaving(true);
      try {
        const data = await savePreferences({...snapshot, revision: revision.current, action});
        revision.current = data.revision; lastSaved.current = JSON.stringify(snapshot);
        if (alive.current) setError(null);
        return data;
      } finally {if (alive.current) setSaving(false);}
    });
    queue.current = task; return task;
  }
  useEffect(() => {
    if (preview || terminal.current || lastSaved.current === JSON.stringify({choices, step})) return;
    timer.current = setTimeout(() => persist().catch(error => {if (alive.current && error.name !== 'AbortError') setError(error);}), 500);
    return () => clearTimeout(timer.current);
  }, [choices, step]);
  async function move(target, action = 'draft', leave = false) {
    // The isolated preview keeps choices in React state and never calls the save API.
    if (preview) {
      if (leave || action === 'skip') navigate(typeof leave === 'string' ? leave : '/');
      else if (action === 'complete') setPreviewDone(true);
      else {setPreviewDone(false); setStep(target);}
      return;
    }
    if (navigating.current) return;
    navigating.current = true; terminal.current = true; clearTimeout(timer.current); setBusy(true); setError(null);
    try {
      await persist(action, target);
      if (!alive.current) return;
      if (leave || action !== 'draft') navigate(typeof leave === 'string' ? leave : '/find', {replace: true});
      else setStep(target);
    } catch (error) {if (alive.current) setError(error);}
    finally {navigating.current = false; terminal.current = false; if (alive.current) setBusy(false);}
  }
  function toggle(key, value) {
    setChoices(current => ({...current, [key]: current[key].includes(value) ? current[key].filter(item => item !== value) : [...current[key], value]}));
  }
  function skipStep() {
    setChoices(current => ({...current, ...(step === 1 ? {goals: []} : step === 2 ? {maxCost: null, maxTime: null} : step === 3 ? {categories: []} : {pantry: []})}));
    setStep(value => value + 1);
  }
  const group = (title, key, values) => <fieldset disabled={busy} className="setup-chip-group"><legend>{title}</legend><div className="setup-chips">{values.map(([value, label]) => <label key={String(value)} className="setup-chip"><input type="radio" name={key} checked={choices[key] === value} onChange={() => setChoices(current => ({...current, [key]: value}))} /><span>{label}</span></label>)}</div></fieldset>;
  return <div className="setup-shell">
    <header className="setup-masthead"><Link className="wordmark" to="/" onClick={event => {if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {event.preventDefault(); move(step, 'draft', '/');}}}>ulamify.</Link><LanguagePicker /><Button variant="ghost" onClick={() => move(step, 'draft', true)} disabled={busy}>{preview ? pw.exit : w.save}</Button></header>
    <div className="setup-workspace">
      <aside className="setup-story"><p className="eyebrow">{editing ? w.settings : w.eyebrow}</p><p className="setup-story-title">{w.intro}</p><p className="muted">{editing ? w.settingsHelp : w.help}</p>
        <ol>{w.labels.map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined}><span aria-hidden="true">{index + 1 < step ? '✓' : String(index + 1).padStart(2, '0')}</span>{label}</li>)}</ol>
      </aside>
      <section className="setup-panel" aria-labelledby="setup-title">
        {preview && <p className="small muted">{pw.notice}</p>}
        <div className="setup-progress"><span>{t('Step {step} of {count}', {step, count: 5})}</span><progress max="5" value={step} aria-label={t('Setup progress')} /></div>
        <div key={step} className="setup-step"><h1 id="setup-title" ref={heading} tabIndex={-1}>{w.steps[step - 1]}</h1><p className="muted">{w.hints[step - 1]}</p>
          {step === 1 && <fieldset className="setup-goals" disabled={busy}><legend className="sr-only">{w.steps[0]}</legend>{Object.entries(w.goals).map(([key, [title, detail]], index) => <label key={key} className="setup-choice"><input type="checkbox" checked={choices.goals.includes(key)} onChange={() => toggle('goals', key)} /><span className="setup-choice-number" aria-hidden="true">0{index + 1}</span><span><strong>{title}</strong><span className="small muted">{detail}</span></span><span className="setup-check" aria-hidden="true">{choices.goals.includes(key) ? '✓' : '+'}</span></label>)}</fieldset>}
          {step === 2 && <div className="setup-limits">{group(w.budget, 'maxCost', [[null, w.anyBudget], ...[100,150,200,300].map(value => [value, `₱${value} ${w.orLess}`])])}{group(w.time, 'maxTime', [[null, w.anyTime], ...[20,30,45,60].map(value => [value, `${value} ${w.minutes}`])])}</div>}
          {step === 3 && <>{categories.loading ? <Loading /> : categories.error ? <ErrorState error={categories.error} retry={categories.reload} /> : <fieldset disabled={busy} className="setup-chip-group"><legend className="sr-only">{w.steps[2]}</legend><div className="setup-chips">{[...new Set([...(categories.data || []), ...choices.categories])].map(name => <label key={name} className="setup-chip"><input type="checkbox" checked={choices.categories.includes(name)} disabled={!choices.categories.includes(name) && choices.categories.length >= 10} onChange={() => toggle('categories', name)} /><span>{t(name)}</span></label>)}</div><p className="small muted">{w.limitCategories}</p></fieldset>}</>}
          {step === 4 && <><div className="field"><label htmlFor="setup-ingredient">{w.ingredient}</label><input id="setup-ingredient" type="search" value={query} maxLength={100} onChange={event => setQuery(event.target.value)} aria-describedby="setup-ingredient-help" /><p id="setup-ingredient-help" className="small muted">{w.ingredientHelp}</p></div>
            <div className="setup-pantry-selected">{choices.pantry.map(name => <button key={name} className="ingredient-chip" disabled={busy} onClick={() => toggle('pantry', name)} aria-label={`${w.remove} ${ingredientLabel(name, language)}`}><span>{ingredientLabel(name, language)}</span><span aria-hidden="true">×</span></button>)}</div>
            <p className="small muted">{choices.pantry.length} {w.selectedCount}</p>
            {ingredients.loading ? <Loading /> : ingredients.error ? <ErrorState error={ingredients.error} retry={ingredients.reload} /> : <fieldset disabled={busy} className="setup-chip-group"><legend className="sr-only">{w.ingredient}</legend><div className="setup-chips">{(ingredients.data || []).map(name => <label key={name} className="setup-chip"><input type="checkbox" checked={choices.pantry.includes(name)} disabled={!choices.pantry.includes(name) && choices.pantry.length >= 50} onChange={() => toggle('pantry', name)} /><span>{ingredientLabel(name, language)}</span></label>)}</div>{!ingredients.data?.length && <p>{w.noIngredient}</p>}</fieldset>}</>}
          {step === 5 && <dl className="setup-review">{[
            choices.goals.map(goal => w.goals[goal]?.[0]).join(' · ') || w.empty,
            `${choices.maxCost === null ? w.anyBudget : '₱' + choices.maxCost + ' ' + w.orLess} · ${choices.maxTime === null ? w.anyTime : choices.maxTime + ' ' + w.minutes}`,
            choices.categories.map(name => t(name)).join(' · ') || w.empty,
            choices.pantry.map(name => ingredientLabel(name, language)).join(', ') || w.none,
          ].map((value, index) => <div key={index}><dt>{w.labels[index]}</dt><dd><span>{value}</span><Button variant="ghost" className="text-button" aria-label={`${w.edit}: ${w.labels[index]}`} disabled={busy} onClick={() => move(index + 1)}>{w.edit} →</Button></dd></div>)}</dl>}
        </div>
        <FormError error={error} />{error && <Button variant="secondary" onClick={reload} disabled={busy}>{w.reload}</Button>}
        <footer className="setup-actions"><p className="small muted" role="status">{preview ? (previewDone ? pw.complete : pw.notice) : error ? (language === 'fil' ? 'Hindi pa na-save ang mga pagbabago.' : 'Changes have not been saved.') : saving || lastSaved.current !== JSON.stringify({choices, step}) ? w.saving : w.saved}</p><div className="row-actions"><Button variant="secondary" disabled={busy || step === 1} onClick={() => move(step - 1)}>{w.back}</Button><Button disabled={busy} onClick={() => previewDone ? reload() : move(step === 5 ? 5 : step + 1, step === 5 ? 'complete' : 'draft')}>{busy ? w.saving : previewDone ? pw.restart : step === 5 ? (preview ? pw.finish : w.finish) : w.next} <span aria-hidden="true">→</span></Button></div>
          <div className="setup-optional-actions">{step < 5 && <button className="text-button small" disabled={busy} onClick={skipStep}>{w.skipStep}</button>}{!editing && !preview && <button className="text-button small" disabled={busy} onClick={() => move(step, 'skip', true)}>{w.skip}</button>}<span className="small muted">{preview ? pw.leave : w.leaveNote}</span></div>
        </footer>
      </section>
    </div>
  </div>;
}

export default function Onboarding({editing = false}) {
  const {preferences, preferencesLoading, preferencesError, refreshPreferences, user, savePreferences} = useAuth();
  if (preferencesLoading || (!preferences && !preferencesError)) return <div className="section"><Loading /></div>;
  if (preferencesError) return <div className="section"><ErrorState error={preferencesError} retry={() => refreshPreferences().catch(() => {})} /></div>;
  if (!editing && (!preferences.eligible || preferences.status !== 'pending')) return <Navigate to="/find" replace />;
  return <SetupForm key={user.id + '-' + editing + '-' + (preferencesError ? 'error' : '')} initial={preferences} editing={editing} savePreferences={savePreferences} reload={() => window.location.reload()} />;
}

// Outside AppProvider: no session, favorite, account-preference or pantry-storage effects.
export function OnboardingPreview() {
  const {t} = useText();
  const initial = {step: 1, revision: 0, draft: {goals: [], maxCost: null, maxTime: null, categories: [], pantry: []}};
  return <div className="app-shell setup-layout"><a className="skip-link" href="#main-content">{t('Skip to content')}</a><main id="main-content" tabIndex={-1}><SetupForm preview initial={initial} reload={() => window.location.reload()} /></main></div>;
}
