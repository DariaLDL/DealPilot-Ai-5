import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalPhrase, findTermMatches } from './text-matching.ts';

test('Russian furniture inflections share a canonical form', () => {
  for (const word of ['мебели', 'мебелью', 'МЕБЕЛЬ']) {
    assert.equal(canonicalPhrase(word), canonicalPhrase('мебель'));
    assert.deepEqual(findTermMatches(['мебель'], `Поставка ${word}`), ['мебель']);
  }
});

test('adjective and noun inflections match without losing the phrase qualifier', () => {
  assert.deepEqual(findTermMatches(['офисная мебель'], 'Комплексная поставка офисной мебели'), ['офисная мебель']);
  assert.deepEqual(findTermMatches(['школьная мебель'], 'Поставка школьной мебелью'), ['школьная мебель']);
  assert.deepEqual(findTermMatches(['офисная мебель'], 'Поставка медицинской мебели'), []);
  assert.deepEqual(findTermMatches(['офисная мебель'], 'Офисная техника и медицинская мебель'), []);
});

test('exclusion phrases also recognize Russian inflections', () => {
  assert.deepEqual(findTermMatches(['ремонт автомобилей'], 'Услуги по ремонту автомобиля'), ['ремонт автомобилей']);
});

test('word boundaries and exact Latin identifiers prevent substring matches', () => {
  assert.deepEqual(findTermMatches(['мед', 'CRM'], 'Медицинское оборудование и CRM'), ['CRM']);
  assert.deepEqual(findTermMatches(['CRM'], 'CRMPlus'), []);
});

test('е/ё and Russian case endings are normalized', () => {
  assert.deepEqual(findTermMatches(['чёрный шкаф'], 'Поставка черных шкафов'), ['чёрный шкаф']);
});
