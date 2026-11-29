import {translateUi, filipinoMessages} from './messages.js';
const messages = {
  'Your meal calendar changed. Refresh it before trying again.': 'Nabago ang kalendaryo mo. I-load muli bago subukan ulit.',
  'This planned dish could not be found.': 'Hindi makita ang nakaplanong ulam na ito.',
  'This meal slot already has a dish. Edit that dish to replace it.': 'May ulam na sa oras na ito. Baguhin ang nakaplanong ulam para palitan ito.',
  'Choose a valid calendar date between 2000 and 2100.': 'Pumili ng wastong petsa mula 2000 hanggang 2100.',
  'Choose a calendar range of up to 42 days.': 'Pumili ng saklaw na hanggang 42 araw.',
  'Please wait before making more meal calendar changes.': 'Maghintay bago gumawa ng iba pang pagbabago sa kalendaryo.',
  'Your setup changed in another tab. Reload it before saving.': 'Nagbago ang setup sa ibang tab. I-load muli ito bago mag-save.',
  'This setup is already finished. You can edit your cooking preferences.': 'Tapos na ang setup. Maaari mong baguhin ang mga pinili mo sa pagluluto.',
  'Some categories are no longer available. Refresh the choices.': 'Hindi na available ang ilang kategorya. I-load muli ang mga pagpipilian.',
  'Choose ingredients from the suggestions.': 'Pumili ng sangkap mula sa mga mungkahi.',
  'Choose valid recipe categories.': 'Pumili ng mga wastong kategorya ng recipe.',
  'Please wait before saving more cooking preferences.': 'Maghintay bago mag-save ng iba pang mga pinili sa pagluluto.',
  'Choose saved collections from favorites.': 'Pumili ng mga koleksyon mula sa mga naka-save na recipe.',
  'Please check the following fields.': 'Pakisuri ang mga sumusunod na field.',
  'Please check the highlighted fields.': 'Pakisuri ang mga naka-highlight na field.',
  'Your passwords don’t match.': 'Hindi magkatugma ang mga password.',
  'Enter the same password again.': 'Ilagay muli ang parehong password.',
  'Email or password is incorrect.': 'Mali ang email o password.',
  'This reset link is invalid or expired. Request a new link.': 'Hindi tama o paso na ang reset link. Humingi ng bagong link.',
  'Use no more than 72 UTF-8 bytes.': 'Gumamit ng hindi hihigit sa 72 UTF-8 bytes.',
  'Unable to create an account with these details.': 'Hindi makagawa ng account gamit ang impormasyong ito.',
  'Something went wrong. Please try again.': 'May nangyaring mali. Pakisubukan muli.',
  'Log in to continue.': 'Mag-log in upang magpatuloy.',
  'We couldn’t reach the kitchen. Check your connection and try again.': 'Hindi makakonekta sa Ulamify. Suriin ang iyong koneksyon at subukan muli.',
  'Too many requests. Please wait and try again.': 'Masyadong maraming kahilingan. Maghintay at subukan muli.',
  'Too many attempts. Please try again later.': 'Masyadong maraming pagsubok. Subukan muli mamaya.',
  'The server returned an unexpected response. Please try again.': 'Hindi inaasahan ang tugon ng server. Subukan muli.',
  'This recipe is no longer here.': 'Hindi na available ang recipe na ito.',
  'This kitchen could not be found.': 'Hindi makita ang kusinang ito.',
  'This account is banned.': 'Naka-ban ang account na ito.',
  'Administrator access is required.': 'Kailangan ng administrator access.',
  'This account or contribution already exists.': 'May ganitong account o ambag na.',
  'The related content changed. Refresh and try again.': 'Nagbago ang kaugnay na nilalaman. I-refresh at subukan muli.',
  'This photo is still in use. Refresh and try again.': 'Ginagamit pa ang larawang ito. I-refresh at subukan muli.',
  'Choose up to 50 ingredients, each under 100 characters.': 'Pumili ng hanggang 50 sangkap, bawat isa ay mas maikli sa 100 character.',
  'Please wait before submitting more contributions.': 'Maghintay bago magpadala ng iba pang ambag.',
  'You already reviewed this recipe.': 'May review ka na para sa recipe na ito.',
  'Only the owner can change this recipe.': 'Ang may-ari lamang ang maaaring magbago ng recipe na ito.',
  'Use the other language and translate every step.': 'Gamitin ang kabilang wika at isalin ang bawat hakbang.',
  'Choose each ingredient once from this recipe.': 'Piliin nang isang beses lamang ang bawat sangkap mula sa recipe na ito.',
  'Invalid email address': 'Maglagay ng wastong email address.',
  'Choose a JPEG, PNG or WebP photo up to 8 MB.': 'Pumili ng JPEG, PNG o WebP na larawan na hanggang 8 MB.',
  'Photo uploaded. Publish or save the recipe to attach it.': 'Na-upload ang larawan. I-publish o i-save ang recipe upang ikabit ito.',
  'Unused uploads are kept temporarily and can be cleaned up later.': 'Pansamantalang itinatago ang mga hindi ginagamit na upload at maaaring linisin sa ibang pagkakataon.',
};
export function translateMessage(message, language) {return language === 'fil' ? (Object.hasOwn(messages, message) ? messages[message] : translateUi(message, language)) : message;}
const translatedValues = new Set([...Object.values(messages), ...Object.values(filipinoMessages)]);
export function messageLanguage(message, language) {
  return language === 'fil' && (Object.hasOwn(messages, message) || Object.hasOwn(filipinoMessages, message) || translatedValues.has(message)) ? 'fil' : 'en';
}
export function fieldMessage(field, language) {
  if (field.messages?.[language]) return field.messages[language];
  if (language !== 'fil') return field.message;
  const v = field.validation;
  if (v?.code === 'too_small') {
    if (v.origin === 'string') return `Gumamit ng hindi bababa sa ${v.minimum} character.`;
    if (v.origin === 'array') return `Pumili o magdagdag ng hindi bababa sa ${v.minimum} item.`;
    if (v.origin === 'number') return `Ang pinakamababa ay ${v.minimum}.`;
  }
  if (v?.code === 'too_big') {
    if (v.origin === 'string') return `Gumamit ng hindi hihigit sa ${v.maximum} character.`;
    if (v.origin === 'array') return `Hanggang ${v.maximum} item lamang.`;
    if (v.origin === 'number') return `Ang pinakamataas ay ${v.maximum}.`;
  }
  if (v?.code === 'invalid_format') return v.format === 'email' ? 'Maglagay ng wastong email address.' : 'Sundin ang hinihinging format.';
  if (v?.code === 'invalid_value') return 'Pumili ng wastong halaga.';
  if (v?.code === 'invalid_type') return 'Maglagay ng wastong halaga.';
  return translateMessage(field.message, language);
}
export function fieldMessageLanguage(field, language) {
  if (!field) return language;
  return language === 'fil' && fieldMessage(field, language) !== field.message ? 'fil' : messageLanguage(field.message, language);
}
export function validityMessage(element, language) {
  if (language !== 'fil') return element.validationMessage;
  const v = element.validity;
  if (v.valueMissing) return 'Punan ang field na ito.';
  if (v.typeMismatch) return element.type === 'email' ? 'Maglagay ng wastong email address.' : 'Maglagay ng wastong halaga.';
  if (v.tooShort) return `Gumamit ng hindi bababa sa ${element.minLength} character.`;
  if (v.tooLong) return `Gumamit ng hindi hihigit sa ${element.maxLength} character.`;
  if (v.rangeUnderflow) return `Ang pinakamababa ay ${element.min}.`;
  if (v.rangeOverflow) return `Ang pinakamataas ay ${element.max}.`;
  if (v.patternMismatch) return 'Sundin ang hinihinging format.';
  if (v.stepMismatch || v.badInput) return 'Maglagay ng wastong numero.';
  return element.validationMessage;
}
