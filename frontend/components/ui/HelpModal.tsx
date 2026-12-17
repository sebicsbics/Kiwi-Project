import { Modal, ScrollView, View } from 'react-native';
import { Button } from './Button';
import { Text } from './Text';

interface HelpModalProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  tips: string[];
}

export function HelpModal({ visible, onClose, title, tips }: HelpModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-ink/60 px-5 py-12">
        <View className="max-h-full w-full max-w-lg rounded-[32px] bg-white p-6">
          <Text accessibilityRole="header" className="mb-4 font-display text-xl text-ink">{title}</Text>
          <ScrollView className="shrink" contentContainerClassName="gap-4">
            {tips.map((tip, index) => (
              <View key={tip} className="flex-row gap-3">
                <View className="h-7 w-7 items-center justify-center rounded-full bg-primary-tint">
                  <Text className="font-display text-sm text-primary-dark">{index + 1}</Text>
                </View>
                <Text className="flex-1 text-base leading-6 text-ink">{tip}</Text>
              </View>
            ))}
          </ScrollView>
          <Button className="mt-6" onPress={onClose}>Entendido</Button>
        </View>
      </View>
    </Modal>
  );
}
