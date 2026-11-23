import { useEffect, useRef, useState } from 'react';
import { Button, InputField } from './ui';

const idle = {status: 'idle', remaining: 0, deadline: null};
export function CookingTimer() {
  const [minutes, setMinutes] = useState('5');
  const [timer, setTimer] = useState(idle);
  const control = useRef(null);
  const valid = /^\d+$/.test(minutes) && Number(minutes) >= 1 && Number(minutes) <= 180;
  useEffect(() => {
    if (timer.status !== 'running') return;
    const update = () => setTimer(current => {
      if (current.status !== 'running') return current;
      // A deadline avoids accumulating drift when a background tab throttles callbacks.
      const remaining = Math.max(0, current.deadline - Date.now());
      return {...current, remaining, status: remaining ? 'running' : 'done'};
    });
    const interval = window.setInterval(update, 250);
    document.addEventListener('visibilitychange', update);
    return () => {window.clearInterval(interval); document.removeEventListener('visibilitychange', update);};
  }, [timer.status]);
  const seconds = Math.ceil(timer.remaining / 1000);
  const display = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const message = {idle: '', running: 'Timer running.', paused: 'Timer paused.', done: 'Timer finished. Check your food.'}[timer.status];
  function start() {
    if (!valid) return;
    const remaining = Number(minutes) * 60000;
    setTimer({status: 'running', remaining, deadline: Date.now() + remaining});
  }
  function pause() {
    setTimer(current => {
      const remaining = Math.max(0, current.deadline - Date.now());
      return {status: remaining ? 'paused' : 'done', remaining, deadline: null};
    });
  }
  function resume() {setTimer(current => ({...current, status: 'running', deadline: Date.now() + current.remaining}));}
  function cancel() {setTimer(idle); control.current?.focus();}
  return <section className="cooking-timer" aria-labelledby="timer-heading">
    <h2 id="timer-heading">Cooking timer</h2>
    <p className="small muted" id="timer-help">Start it when you’re ready. It keeps running between steps, but stops when you leave cooking mode or close this tab or browser. Keep this page open; background alerts may be delayed.</p>
    <div className="timer-setup">{timer.status === 'idle' ? <>
      <InputField label="Timer minutes" type="number" min={1} max={180} step={1} value={minutes} onChange={event => setMinutes(event.target.value)} help="Choose 1–180 whole minutes." />
    </> : <>
      <p className="timer-digits" role="timer" aria-live="off" aria-label={`Time remaining ${display}`}>{display}</p>
    </>}</div>
    <div className="row-actions">
      {/* One persistent button keeps keyboard focus through start, pause and completion. */}
      <Button ref={control} variant={timer.status === 'running' ? 'secondary' : 'primary'} onClick={timer.status === 'running' ? pause : timer.status === 'paused' ? resume : start} disabled={['idle', 'done'].includes(timer.status) && !valid} aria-describedby="timer-help">{{idle: 'Start timer', running: 'Pause timer', paused: 'Resume timer', done: 'Start timer again'}[timer.status]}</Button>
      {timer.status !== 'idle' && <Button variant="secondary" onClick={cancel}>Cancel timer</Button>}
    </div>
    <p role="status" aria-atomic="true" className={timer.status === 'done' ? 'timer-finished' : 'small'}>{message}</p>
  </section>;
}
