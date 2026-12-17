import { View, Pressable, Alert } from 'react-native';
import { useState } from 'react';
import { Input, Button, Text } from '@/components/ui';
import { useSingleFlight } from '@/lib/singleFlight';

interface OtpFormProps {
  email: string;
  submitLabel?: string;
  /** Recovery flow: the email may not exist, so never promise that a code was sent. */
  conditional?: boolean;
  onVerify: (code: string) => Promise<void>;
  onResend: () => Promise<void>;
}

export function OtpForm({ email, submitLabel = 'Verificar', conditional, onVerify, onResend }: OtpFormProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const once = useSingleFlight();

  const run = (action: () => Promise<void>, onOk?: () => void) => once(async () => {
    setIsLoading(true);
    try {
      await action();
      onOk?.();
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setIsLoading(false);
    }
  });

  const handleVerify = () => {
    if (!/^\d{6}$/.test(code)) {
      setError('Ingresa el código de 6 dígitos');
      return;
    }
    run(() => onVerify(code));
  };

  return (
    <View className="gap-5">
      <Text className="text-base leading-6 text-muted">
        {conditional
          ? `Si ${email} está registrado, te enviaremos un código de 6 dígitos.`
          : `Enviamos un código de 6 dígitos a ${email}.`}
      </Text>
      <Input
        label="Código de verificación"
        placeholder="000000"
        value={code}
        onChangeText={(text) => {
          setCode(text.replace(/\D/g, '').slice(0, 6));
          setError('');
        }}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        error={error}
        className="text-center font-display text-2xl tracking-[8px]"
      />
      <Button size="lg" onPress={handleVerify} loading={isLoading}>{submitLabel}</Button>
      <Pressable
        accessibilityRole="button"
        disabled={isLoading}
        onPress={() => run(onResend, () => Alert.alert('Listo', conditional ? 'Si el email está registrado, te enviaremos un código.' : 'Te enviamos un nuevo código.'))}
        className="min-h-11 items-center justify-center"
      >
        <Text className="font-semibold text-base text-primary-dark">Reenviar código</Text>
      </Pressable>
    </View>
  );
}
