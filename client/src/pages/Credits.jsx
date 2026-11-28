import {useText} from '../context/LanguageContext';
import { Heading } from '../components/ui';
const photos = [
  ['Chicken adobo', 'dbgg1979', 'CC BY 2.0', 'Chicken_adobo.jpg', 'https://creativecommons.org/licenses/by/2.0/'],
  ['Chicken tinola', 'Anne Molina', 'CC BY-SA 4.0', 'Chicken_tinola.jpg', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['Eggplant torta', 'whologwhy', 'CC BY 2.0', 'EGGPLANT_TORTA.jpg', 'https://creativecommons.org/licenses/by/2.0/'],
  ['Sinigang', 'Jessartcam', 'CC BY-SA 4.0', 'The_Best_Sinigang_Cuisine.jpg', 'https://creativecommons.org/licenses/by-sa/4.0/'],
  ['Pancit Ilonggo Style', 'pulaw', 'CC BY 2.0', 'Pancit_Ilonggo_Style_-_12110747826.jpg', 'https://creativecommons.org/licenses/by/2.0/'],
];
export default function Credits() {const {t} = useText(); return <div className="section credits-page"><Heading title={t("Food from real kitchens.")} description={t("Photographs are cropped and resized. Sample recipe authors, ratings and prices are independent of the photographers.")} />{photos.map(([title, author, license, source, url]) => <article className="photo-credit" key={title}><h2><a href={`https://commons.wikimedia.org/wiki/File:${source}`}><span lang="en">{title}</span> ↗</a></h2><p className="muted">{author} · <a href={url}>{license}</a></p></article>)}<p className="small muted">{t("Cropped adaptations of CC BY-SA photographs retain their respective share-alike licenses. No photographer endorsement is implied.")}</p></div>;}
