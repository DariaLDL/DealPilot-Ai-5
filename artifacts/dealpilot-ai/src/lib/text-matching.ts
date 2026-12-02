import { stemmer } from '@orama/stemmers/russian';

// Local stemming removes Russian inflectional endings. It is not synonym matching.
// Latin identifiers and numbers remain exact, and phrases retain word order.
function tokens(value: string): string[] {
  const words = value.toLocaleLowerCase('ru').replace(/ё/g, 'е').match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.map((word) => /^[а-я]+$/u.test(word) ? stemmer(word) : word);
}

export function canonicalPhrase(value: string): string {
  return tokens(value).join(' ');
}

export function findTermMatches(sourceTerms: string[], text: string): string[] {
  const textTokens = tokens(text);
  return sourceTerms.filter((term) => {
    const phrase = tokens(term);
    if (!phrase.length) return false;
    return textTokens.some((_, index) =>
      phrase.every((word, offset) => textTokens[index + offset] === word));
  });
}
