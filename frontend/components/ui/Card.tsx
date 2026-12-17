import { View, type ViewProps } from 'react-native';

export function Card({ className = '', ...props }: ViewProps) {
  return <View className={`rounded-3xl border border-line bg-white p-5 ${className}`} {...props} />;
}
