export const CONTRACT_STATUSES = [
  'published', 'joined', 'funded', 'shipped', 'received', 'completed', 'disputed', 'refunded',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];
export type Tone = 'neutral' | 'success' | 'warning' | 'info' | 'violet' | 'danger';

const INFO: Record<ContractStatus, { text: string; tone: Tone }> = {
  published: { text: 'Publicado', tone: 'neutral' },
  joined: { text: 'Por pagar', tone: 'warning' },
  funded: { text: 'En custodia', tone: 'info' },
  shipped: { text: 'En tránsito', tone: 'violet' },
  received: { text: 'Recibido', tone: 'success' },
  completed: { text: 'Completado', tone: 'success' },
  disputed: { text: 'En disputa', tone: 'danger' },
  refunded: { text: 'Reembolsado', tone: 'neutral' },
};

export function statusInfo(status: string): { text: string; tone: Tone } {
  return (INFO as Record<string, { text: string; tone: Tone }>)[status] ?? { text: 'Desconocido', tone: 'neutral' };
}

const IN_CUSTODY: readonly ContractStatus[] = ['funded', 'shipped', 'received', 'disputed'];

/** Money Kiwi is holding right now across these contracts: paid, but neither released nor refunded. */
export function custodyCents(contracts: { status: ContractStatus; price_cents: number }[]): number {
  return contracts.reduce((sum, c) => (IN_CUSTODY.includes(c.status) ? sum + c.price_cents : sum), 0);
}
