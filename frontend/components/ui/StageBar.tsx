import { View } from 'react-native';
import { timelineStates } from '@/utils/contractActions';
import type { ContractStatus } from '@/utils/contractStatus';

const FILL = { completed: 'bg-primary', active: 'bg-primary-light', pending: 'bg-line' };

/** Escrow progress in five segments; nothing for disputed/refunded, which have no linear path. */
export function StageBar({ status }: { status: ContractStatus }) {
  const steps = timelineStates(status);
  if (!steps) return null;
  const done = steps.filter((s) => s === 'completed').length;
  return (
    <View accessible accessibilityLabel={`Etapa ${done} de ${steps.length}`} className="flex-row gap-1">
      {steps.map((state, i) => (
        <View key={i} className={`h-1 flex-1 rounded-full ${FILL[state]}`} />
      ))}
    </View>
  );
}
