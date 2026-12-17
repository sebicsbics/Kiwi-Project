import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, type LucideIcon } from 'lucide-react-native';
import { Text } from './Text';
import colors from '@/theme/colors.json';

export function IconButton({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      className="h-11 w-11 items-center justify-center rounded-full border border-line bg-white active:bg-surface"
    >
      <Icon size={20} color={colors.ink} strokeWidth={2.25} />
    </Pressable>
  );
}

export function ScreenHeader({ title, right, onBack = () => router.back() }: { title?: string; right?: ReactNode; onBack?: () => void }) {
  const { top } = useSafeAreaInsets();
  return (
    <View className="flex-row items-center gap-3 bg-surface px-5 pb-3" style={{ paddingTop: top + 12 }}>
      <StatusBar style="dark" />
      <IconButton icon={ArrowLeft} label="Volver" onPress={onBack} />
      <Text accessibilityRole="header" numberOfLines={1} className="flex-1 font-display text-xl text-ink">{title}</Text>
      {right}
    </View>
  );
}
