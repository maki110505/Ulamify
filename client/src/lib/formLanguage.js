const messages = {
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
};
export function translateMessage(message, language) {return language === 'fil' ? messages[message] || message : message;}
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
