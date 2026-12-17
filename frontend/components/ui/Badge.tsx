import { View } from 'react-native';
import { Text } from './Text';
import { statusInfo, type Tone } from '@/utils/contractStatus';

const TONES: Record<Tone, { box: string; dot: string; text: string }> = {
  neutral: { box: 'bg-surface', dot: 'bg-faint', text: 'text-muted' },
  success: { box: 'bg-primary-tint', dot: 'bg-primary', text: 'text-primary-dark' },
  warning: { box: 'bg-warning-tint', dot: 'bg-warning', text: 'text-warning' },
  info: { box: 'bg-info-tint', dot: 'bg-info', text: 'text-info' },
  violet: { box: 'bg-violet-tint', dot: 'bg-violet', text: 'text-violet' },
  danger: { box: 'bg-danger-tint', dot: 'bg-danger', text: 'text-danger' },
};

export function Badge({ tone, children }: { tone: Tone; children: string }) {
  const t = TONES[tone];
  return (
    <View className={`flex-row items-center gap-1.5 self-start rounded-full px-2.5 py-1 ${t.box}`}>
      <View className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />
      <Text className={`font-semibold text-xs ${t.text}`}>{children}</Text>
    </View>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const { text, tone } = statusInfo(status);
  return <Badge tone={tone}>{text}</Badge>;
}
