import { Pressable, View } from 'react-native';
import { BookUser, CarFront, CircleCheck, IdCard, type LucideIcon } from 'lucide-react-native';
import { Text } from './Text';
import colors from '@/theme/colors.json';

export type DocumentType = 'id-card' | 'passport' | 'driver-license';

const OPTIONS: { type: DocumentType; label: string; icon: LucideIcon }[] = [
  { type: 'id-card', label: 'Carnet de identidad', icon: IdCard },
  { type: 'passport', label: 'Pasaporte', icon: BookUser },
  { type: 'driver-license', label: 'Licencia de conducir', icon: CarFront },
];

interface DocumentTypeSelectorProps {
  selectedType: DocumentType | null;
  onSelect: (type: DocumentType) => void;
}

export function DocumentTypeSelector({ selectedType, onSelect }: DocumentTypeSelectorProps) {
  return (
    <View accessibilityRole="radiogroup" className="gap-3">
      {OPTIONS.map(({ type, label, icon: Icon }) => {
        const selected = selectedType === type;
        return (
          <Pressable
            key={type}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onSelect(type)}
            className={`flex-row items-center gap-4 rounded-3xl border-2 p-4 ${selected ? 'border-primary bg-primary-tint' : 'border-line bg-white active:bg-surface'}`}
          >
            <View className={`h-12 w-12 items-center justify-center rounded-2xl ${selected ? 'bg-primary' : 'bg-surface'}`}>
              <Icon size={24} color={selected ? colors.ink : colors.muted} strokeWidth={2} />
            </View>
            <Text className="flex-1 font-semibold text-base text-ink">{label}</Text>
            {selected && <CircleCheck size={24} color={colors.primary.dark} strokeWidth={2} />}
          </Pressable>
        );
      })}
    </View>
  );
}
