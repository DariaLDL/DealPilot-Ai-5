import assert from 'node:assert/strict';
import test from 'node:test';
import { applicationInput } from './my-applications.ts';
import {
  DEFAULT_APPLICATION_CHECKLIST,
  initialApplicationChecklist,
} from './application-preparation.ts';

test('new applications start with the five preparation steps, each unchecked', () => {
  const checklist = initialApplicationChecklist();
  assert.deepEqual(checklist.map(({ text, completed, comment }) => ({ text, completed, comment })), [
    { text: 'Проверить требования', completed: false, comment: '' },
    { text: 'Собрать документы', completed: false, comment: '' },
    { text: 'Посчитать экономику', completed: false, comment: '' },
    { text: 'Согласовать цену', completed: false, comment: '' },
    { text: 'Подать заявку', completed: false, comment: '' },
  ]);
  checklist[0]!.completed = true;
  assert.equal(DEFAULT_APPLICATION_CHECKLIST[0]!.completed, false, 'default checklist is not mutated');
});

test('existing checklist edits and the participation decision survive request mapping', () => {
  const checklist = initialApplicationChecklist().map((item, index) => index === 0
    ? { ...item, completed: true, comment: 'Проверено по извещению' }
    : item);
  const input = applicationInput({
    title: 'Закупка для проверки',
    category: 'Закупка',
    organization: 'Заказчик',
    link: '',
    status: 'Найдено',
    nextActionDate: null,
    preparationChecklist: checklist,
    participationDecision: 'Нужно уточнить',
    participationReason: 'Запросить разъяснение по срокам',
    comment: '',
    addedAt: '2026-11-11T00:00:00.000Z',
  });

  assert.equal(input.preparationChecklist[0]?.completed, true);
  assert.equal(input.preparationChecklist[0]?.comment, 'Проверено по извещению');
  assert.equal(input.participationDecision, 'Нужно уточнить');
  assert.equal(input.participationReason, 'Запросить разъяснение по срокам');
});

test('legacy applications receive a fresh default checklist in the edit form', () => {
  const defaults = initialApplicationChecklist([]);
  defaults[0]!.text = 'Пользовательский пункт';
  assert.equal(initialApplicationChecklist([])[0]?.text, 'Проверить требования');
});
