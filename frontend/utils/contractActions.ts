import type { ContractStatus } from './contractStatus.ts';

export type Role = 'seller' | 'buyer';
export type StepState = 'completed' | 'active' | 'pending';

/** Mirrors the server FSM: what each role may trigger. Receipt and release are separate buyer steps. */
export function contractActions(role: Role, status: ContractStatus) {
  const buyer = role === 'buyer';
  return {
    pay: buyer && status === 'joined',
    leave: buyer && status === 'joined',
    ship: !buyer && status === 'funded',
    receive: buyer && status === 'shipped',
    release: buyer && status === 'received',
    dispute: status === 'funded' || status === 'shipped' || status === 'received',
  };
}

// Steps: created, paid, shipped, receipt confirmed, funds released.
const DONE_STEPS: Partial<Record<ContractStatus, number>> = {
  published: 1, joined: 1, funded: 2, shipped: 3, received: 4, completed: 5,
};

/** null for disputed/refunded: they can start from several steps, so no linear timeline applies. */
export function timelineStates(status: ContractStatus): StepState[] | null {
  const done = DONE_STEPS[status];
  if (done === undefined) return null;
  return Array.from({ length: 5 }, (_, i): StepState => (i < done ? 'completed' : i === done ? 'active' : 'pending'));
}

export function disputeReasonProblem(reason: string): string | null {
  const len = reason.trim().length;
  if (len < 10) return 'Describe el problema con al menos 10 caracteres.';
  if (reason.length > 1000) return 'El motivo no puede superar los 1000 caracteres.';
  return null;
}
