import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Main action of a screen, always visible under the scroll content and clear of the system gesture bar. */
export function ActionBar({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View className="gap-3 border-t border-line bg-white px-5 pt-4" style={{ paddingBottom: bottom + 16 }}>
      {children}
    </View>
  );
}
