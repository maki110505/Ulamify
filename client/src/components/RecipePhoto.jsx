import {useText} from '../context/LanguageContext';
import {useState} from 'react';
import {imageUrl, imageMetadata} from '../lib/api';

export function RecipePhoto({image, photo, description, alt, className = '', sizes = '100vw', ...props}) {
  const {t} = useText();
  const [failed, setFailed] = useState(false);
  if (!image || failed) return <div className={`recipe-photo-placeholder ${className}`}><span>{t('No photo yet')}</span></div>;
  const metadata = imageMetadata(image, photo);
  const srcSet = format => metadata?.widths.map(width => imageUrl(image, width, format) + ' ' + width + 'w').join(', ');
  return <picture className="contents">
    {metadata && <source type="image/webp" srcSet={srcSet('webp')} sizes={sizes} />}
    <img {...props} className={className} src={imageUrl(image)} srcSet={srcSet('jpeg')} sizes={sizes}
      width={metadata?.width || props.width} height={metadata?.height || props.height}
      alt={alt === '' ? '' : description || alt} onError={() => setFailed(true)} />
  </picture>;
}

