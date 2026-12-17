// Single source for item condition: UI label <-> DB enum item_condition.
const MAP = {
  'Nuevo': 'new',
  'Usado - como nuevo': 'like_new',
  'Usado - buen estado': 'good',
  'Usado - aceptable': 'fair',
} as const;

export type ItemCondition = (typeof MAP)[keyof typeof MAP];
export const CONDITION_LABELS = Object.keys(MAP) as (keyof typeof MAP)[];

export function conditionToEnum(label: string): ItemCondition | null {
  return (MAP as Record<string, ItemCondition>)[label] ?? null;
}

export function enumToLabel(value: string): string | null {
  return CONDITION_LABELS.find((l) => MAP[l] === value) ?? null;
}
