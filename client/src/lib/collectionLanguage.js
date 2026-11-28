const filipino = {
  all: ['Lahat ng recipe', 'Mga recipe na ibinahagi ng komunidad.'],
  daily: ['Pang-araw-araw', 'Mga pang-araw-araw na ulam mula sa mga panimulang recipe.'],
  merienda: ['Merienda', 'Pancit at arroz caldo para sa meryenda.'],
  budget: ['₱150 o mas mababa', 'Tinatayang kabuuang gastos na ₱150 o mas mababa bawat recipe.'],
  quick: ['30 minuto o mas mabilis', 'Mga recipe na may nakalistang oras ng pagluluto na 30 minuto o mas mabilis.'],
  favorites: ['Mga paborito ng komunidad', 'Mga recipe na may hindi bababa sa limang review, ayon sa average na rating.'],
};
export function collectionLabel(collection, language) {
  const text = language === 'fil' && filipino[collection.id];
  return text ? {...collection, label: text[0], description: text[1]} : collection;
}
