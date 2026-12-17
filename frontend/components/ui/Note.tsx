import { View } from 'react-native';
import { Info, type LucideIcon } from 'lucide-react-native';
import { Text } from './Text';
import colors from '@/theme/colors.json';

const TONES = {
  info: { box: 'bg-info-tint', color: colors.info.DEFAULT },
  warning: { box: 'bg-warning-tint', color: colors.warning.DEFAULT },
  danger: { box: 'bg-danger-tint', color: colors.danger.DEFAULT },
  success: { box: 'bg-primary-tint', color: colors.primary.dark },
};

interface NoteProps {
  tone?: keyof typeof TONES;
  icon?: LucideIcon;
  title?: string;
  children: string;
}

/** Context the user should read before acting. */
export function Note({ tone = 'info', icon: Icon = Info, title, children }: NoteProps) {
  const t = TONES[tone];
  return (
    <View className={`flex-row gap-3 rounded-2xl p-4 ${t.box}`}>
      <Icon size={20} color={t.color} strokeWidth={2} />
      <View className="flex-1">
        {title && <Text className="mb-0.5 font-semibold text-sm text-ink">{title}</Text>}
        <Text className="text-sm leading-5 text-ink">{children}</Text>
      </View>
    </View>
  );
}
