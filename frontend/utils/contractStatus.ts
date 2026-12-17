export const CONTRACT_STATUSES = [
  'published', 'joined', 'funded', 'shipped', 'received', 'completed', 'disputed', 'refunded',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

const INFO: Record<ContractStatus, { text: string; color: string }> = {
  published: { text: 'Publicado', color: 'bg-gray-400' },
  joined: { text: 'Por pagar', color: 'bg-[#F5C542]' },
  funded: { text: 'En custodia', color: 'bg-blue-500' },
  shipped: { text: 'En tránsito', color: 'bg-purple-500' },
  received: { text: 'Recibido', color: 'bg-green-500' },
  completed: { text: 'Completado', color: 'bg-primary-dark' },
  disputed: { text: 'En disputa', color: 'bg-red-500' },
  refunded: { text: 'Reembolsado', color: 'bg-orange-500' },
};

export function statusInfo(status: string): { text: string; color: string } {
  return (INFO as Record<string, { text: string; color: string }>)[status] ?? { text: 'Desconocido', color: 'bg-gray-400' };
}
