import { View } from 'react-native';

/** progress: 0-100 */
export function ProgressBar({ progress }: { progress: number }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: progress }}
      className="h-1.5 w-full overflow-hidden rounded-full bg-line"
    >
      <View className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
    </View>
  );
}
