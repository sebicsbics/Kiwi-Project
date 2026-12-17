import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, type PressableProps } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Text } from './Text';
import colors from '@/theme/colors.json';

type Variant = 'primary' | 'secondary' | 'outline' | 'danger';

interface ButtonProps extends Omit<PressableProps, 'children' | 'disabled'> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
  loading?: boolean;
  disabled?: boolean;
  children: ReactNode; // only strings once every screen is migrated
}

// Dark text on kiwi green: white on #8BC53F is only about 2:1.
const VARIANTS: Record<Variant, { box: string; text: string; color: string }> = {
  primary: { box: 'bg-primary active:bg-primary-light', text: 'text-ink', color: colors.ink },
  secondary: { box: 'bg-ink active:bg-navy', text: 'text-white', color: '#FFFFFF' },
  outline: { box: 'bg-white border border-line active:bg-surface', text: 'text-ink', color: colors.ink },
  danger: { box: 'bg-danger-tint active:opacity-80', text: 'text-danger', color: colors.danger.DEFAULT },
};

export function Button({
  variant = 'primary', size = 'md', icon: Icon, loading = false, disabled = false, children, className = '', ...props
}: ButtonProps) {
  const v = VARIANTS[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={typeof children === 'string' ? children : undefined}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      className={`flex-row items-center justify-center gap-2 rounded-2xl px-5 ${size === 'lg' ? 'min-h-14 py-4' : 'min-h-12 py-3'} ${v.box} ${disabled && !loading ? 'opacity-40' : ''} ${className}`}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color={v.color} />
      ) : (
        <>
          {Icon && <Icon size={20} color={v.color} strokeWidth={2.25} />}
          {typeof children === 'string' ? (
            <Text className={`text-center font-semibold text-base ${v.text}`}>{children}</Text>
          ) : children}
        </>
      )}
    </Pressable>
  );
}
