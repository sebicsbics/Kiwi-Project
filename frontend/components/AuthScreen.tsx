import type { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { IconButton, SeedMark, Text } from '@/components/ui';

interface AuthScreenProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  children: ReactNode;
}

/** Shared frame for login, signup and password recovery. */
export function AuthScreen({ title, subtitle, onBack, children }: AuthScreenProps) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 bg-surface">
      <View pointerEvents="none" className="absolute -right-24 -top-24">
        <SeedMark size={300} opacity={0.14} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingTop: top + 12, paddingBottom: bottom + 24 }}
        contentContainerClassName="w-full max-w-lg self-center px-6"
      >
        <View className="h-11 justify-center">{onBack && <IconButton icon={ArrowLeft} label="Volver" onPress={onBack} />}</View>
        <Image
          source={require('@/assets/images/logo-Kiwi.png')}
          style={{ width: 118, height: 70, marginLeft: -6, marginTop: 20 }}
          resizeMode="contain"
          accessibilityLabel="Kiwi"
        />
        <Text accessibilityRole="header" className="mt-6 font-display text-3xl text-ink">{title}</Text>
        {subtitle && <Text className="mt-2 text-base leading-6 text-muted">{subtitle}</Text>}
        <View className="mt-8 gap-5">{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** "¿No tienes cuenta? Regístrate": secondary way out at the foot of an auth screen. */
export function AuthLink({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  return (
    <View className="flex-row flex-wrap items-center justify-center">
      <Text className="text-base text-muted">{text} </Text>
      <Text accessibilityRole="link" onPress={onPress} suppressHighlighting className="py-3 font-semibold text-base text-primary-dark">
        {action}
      </Text>
    </View>
  );
}
