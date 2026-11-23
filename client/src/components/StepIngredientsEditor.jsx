import { InputField } from './ui';

export function StepIngredientsEditor({ingredients, selected = [], stepNumber, onChange}) {
  function toggle(index, checked) {
    onChange(checked ? [...selected, {index}] : selected.filter(item => item.index !== index));
  }
  return <fieldset className="step-ingredient-editor" data-field-path={`steps.${stepNumber - 1}.ingredients`} tabIndex={-1}><legend>Ingredients for this step (optional)</legend>
    <p className="small muted">Select ingredients used here. Leave a quantity blank to use the recipe’s full quantity. If none are selected, cooking mode shows the full ingredient list.</p>
    {ingredients.map((ingredient, index) => {
      const link = selected.find(item => item.index === index);
      const name = ingredient.name || `Ingredient ${index + 1}`;
      return <div key={index} className="step-ingredient-choice">
        <label><input type="checkbox" checked={!!link} onChange={event => toggle(index, event.target.checked)} />{name}</label>
        {link && <InputField name={`steps.${stepNumber - 1}.ingredients.${selected.findIndex(item => item.index === index)}.quantity`} label={`${name}: quantity in step ${stepNumber}`} value={link.quantity || ''} maxLength={100} placeholder={`${ingredient.amount} ${ingredient.unit}`.trim() || 'Full recipe quantity'} onChange={event => onChange(selected.map(item => item.index === index ? {...item, quantity: event.target.value} : item))} />}
      </div>;
    })}
  </fieldset>;
}
