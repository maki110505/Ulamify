import {useText} from '../context/LanguageContext';
import {Button} from './ui';
import {useEffect, useRef} from 'react';

export function RecipePagination({data, onPage}) {
  const {t} = useText();
  const nav = useRef(null); const requested = useRef(false);
  useEffect(() => {
    if (!data || !requested.current) return;
    const heading = (nav.current?.closest('section') || nav.current?.closest('main'))?.querySelector('h1,h2');
    if (heading) {heading.tabIndex = -1; heading.focus();}
    requested.current = false;
  }, [data]);
  const change = page => {requested.current = true; onPage(page);};
  if (!data || data.totalPages <= 1) return null;
  return <nav ref={nav} className="row-actions recipe-pagination" aria-label={t('Pagination')}>
    <Button variant="secondary" disabled={data.page <= 1} onClick={() => change(data.page - 1)}>{t('Previous')}</Button>
    <span role="status" aria-atomic="true">{t('Page {page} of {pages}', {page: data.page, pages: data.totalPages})}</span>
    <Button variant="secondary" disabled={data.page >= data.totalPages} onClick={() => change(data.page + 1)}>{t('Next')}</Button>
  </nav>;
}
