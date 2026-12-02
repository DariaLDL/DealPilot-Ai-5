import type {
  DealPilotApplicationChecklistItem,
  DealPilotApplicationInput,
} from '@workspace/api-client-react';

export const DEFAULT_APPLICATION_CHECKLIST: DealPilotApplicationChecklistItem[] = [
  { id: 'requirements', text: 'Проверить требования', completed: false, comment: '' },
  { id: 'documents', text: 'Собрать документы', completed: false, comment: '' },
  { id: 'economics', text: 'Посчитать экономику', completed: false, comment: '' },
  { id: 'price', text: 'Согласовать цену', completed: false, comment: '' },
  { id: 'submit', text: 'Подать заявку', completed: false, comment: '' },
];

export function initialApplicationChecklist(
  checklist?: DealPilotApplicationChecklistItem[] | null,
): DealPilotApplicationChecklistItem[] {
  if (checklist?.length) return checklist.map((item) => ({ ...item }));
  return DEFAULT_APPLICATION_CHECKLIST.map((item) => ({ ...item }));
}

export function newApplicationChecklistItem(): DealPilotApplicationChecklistItem {
  return {
    id: `custom-${crypto.randomUUID()}`,
    text: '',
    completed: false,
    comment: '',
  };
}

export type ApplicationPreparationFields = Pick<
  DealPilotApplicationInput,
  'preparationChecklist' | 'participationDecision' | 'participationReason'
>;
