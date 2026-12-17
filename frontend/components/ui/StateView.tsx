import { ActivityIndicator, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Button } from './Button';
import { Text } from './Text';
import colors from '@/theme/colors.json';

interface StateViewProps {
  /** Omit the icon to show a spinner (loading). */
  icon?: LucideIcon;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Loading, empty and error states share one look. */
export function StateView({ icon: Icon, title, message, actionLabel, onAction }: StateViewProps) {
  return (
    <View accessibilityLiveRegion="polite" className="items-center px-8 py-12">
      <View className="mb-5 h-16 w-16 items-center justify-center rounded-2xl bg-primary-tint">
        {Icon ? <Icon size={28} color={colors.primary.dark} strokeWidth={2} /> : <ActivityIndicator color={colors.primary.dark} />}
      </View>
      <Text className="text-center font-display text-lg text-ink">{title}</Text>
      {message && <Text className="mt-2 text-center text-base leading-6 text-muted">{message}</Text>}
      {actionLabel && onAction && <Button className="mt-6" onPress={onAction}>{actionLabel}</Button>}
    </View>
  );
}
