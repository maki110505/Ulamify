import {useLanguage} from '../context/LanguageContext';

export function LanguagePicker() {
  const {language, setLanguage} = useLanguage();
  return <label className="language-control"><span><span lang="en">Language</span> / <span lang="fil">Wika</span></span>
    <select aria-label="Language / Wika" value={language} onChange={event => setLanguage(event.target.value)}>
      <option value="en" lang="en">English</option><option value="fil" lang="fil">Filipino</option>
    </select>
  </label>;
}
