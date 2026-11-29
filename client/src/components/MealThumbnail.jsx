import {RecipePhoto} from './RecipePhoto';

export function MealThumbnail({recipe, small = false}) {
  return <span className={'meal-thumbnail' + (small ? ' meal-thumbnail--small' : '')} aria-hidden="true"><RecipePhoto image={recipe.image} photo={recipe.photo} alt="" sizes="88px" width="88" height="88" /></span>;
}
