import { useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { Eye, EyeOff, type LucideIcon } from 'lucide-react-native';
import { Text } from './Text';
import colors from '@/theme/colors.json';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helper?: string;
  icon?: LucideIcon;
}

export function Input({ label, error, helper, icon: Icon, className = '', secureTextEntry, onFocus, onBlur, ...props }: InputProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const border = error ? 'border-danger' : focused ? 'border-ink' : 'border-line';

  return (
    <View className="w-full">
      {label && <Text className="mb-2 font-medium text-sm text-ink">{label}</Text>}
      <View className={`flex-row items-center rounded-2xl border bg-white ${border}`}>
        {Icon && (
          <View className="pl-4">
            <Icon size={20} color={focused ? colors.ink : colors.faint} strokeWidth={2} />
          </View>
        )}
        <TextInput
          accessibilityLabel={label}
          className={`min-h-14 min-w-0 flex-1 px-4 py-3 font-sans text-base text-ink ${className}`}
          placeholderTextColor={colors.muted}
          secureTextEntry={secureTextEntry && hidden}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          {...props}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Mostrar contraseña' : 'Ocultar contraseña'}
            onPress={() => setHidden(!hidden)}
            className="h-14 w-12 items-center justify-center"
          >
            {hidden ? <Eye size={20} color={colors.muted} /> : <EyeOff size={20} color={colors.muted} />}
          </Pressable>
        )}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" className="mt-1.5 text-sm text-danger">{error}</Text>
      ) : helper ? (
        <Text className="mt-1.5 text-sm text-muted">{helper}</Text>
      ) : null}
    </View>
  );
}
