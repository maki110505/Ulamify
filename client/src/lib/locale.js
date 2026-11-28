export const localeFor = language => language === 'fil' ? 'fil-PH' : 'en-PH';
export const formatNumber = (value, language = 'en') => new Intl.NumberFormat(localeFor(language)).format(value);
export const formatRating = (value, language = 'en') => new Intl.NumberFormat(localeFor(language), {minimumFractionDigits: 1, maximumFractionDigits: 1}).format(value);
