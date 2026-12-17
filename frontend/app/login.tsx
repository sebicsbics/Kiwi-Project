import { Alert } from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { Input, Button, Text } from '@/components/ui';
import { AuthScreen, AuthLink } from '@/components/AuthScreen';
import { OtpForm } from '@/components/OtpForm';
import { authService } from '@/services/auth';
import { useSingleFlight } from '@/lib/singleFlight';

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const once = useSingleFlight();
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);

  const validateEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleLogin = () => once(async () => {
    // Reset errors
    setEmailError('');
    setPasswordError('');

    // Validate email
    if (!email) {
      setEmailError('Ingresa tu correo');
      return;
    }
    if (!validateEmail(email)) {
      setEmailError('Ingresa un correo válido');
      return;
    }

    // Validate password
    if (!password) {
      setPasswordError('Ingresa tu contraseña');
      return;
    }

    setIsLoading(true);

    try {
      await authService.signIn(email.trim(), password);
      // Navigation will be handled by _layout.tsx
    } catch (error: any) {
      if (error.code === 'email_not_confirmed') {
        // Unconfirmed account: always show the code form (they may already have a code);
        // a failed resend (e.g. cooldown right after signup) is only an alert.
        setConfirmEmail(email.trim());
        await authService.resendSignupOtp(email.trim()).catch((e: any) => Alert.alert('Error', e.message));
      } else {
        Alert.alert('Error', error.message);
      }
    } finally {
      setIsLoading(false);
    }
  });

  if (confirmEmail) {
    return (
      <AuthScreen title="Confirma tu correo" onBack={() => setConfirmEmail(null)}>
        <OtpForm
          email={confirmEmail}
          onVerify={(code) => authService.verifySignupOtp(confirmEmail, code)}
          onResend={() => authService.resendSignupOtp(confirmEmail)}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Hola de nuevo" subtitle="Compra y vende con custodia hasta la entrega. Demo: no se mueve dinero real.">
      <Input
        label="Correo"
        icon={Mail}
        placeholder="nombre@correo.com"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          setEmailError('');
        }}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        error={emailError}
      />
      <Input
        label="Contraseña"
        icon={Lock}
        placeholder="Tu contraseña"
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setPasswordError('');
        }}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        error={passwordError}
      />
      <Text
        accessibilityRole="link"
        onPress={() => router.push('/forgot-password')}
        className="-my-2 self-end py-3 font-semibold text-sm text-primary-dark"
      >
        ¿Olvidaste tu contraseña?
      </Text>
      <Button size="lg" onPress={handleLogin} loading={isLoading}>Iniciar sesión</Button>
      <AuthLink text="¿No tienes cuenta?" action="Regístrate" onPress={() => router.push('/signup')} />
    </AuthScreen>
  );
}
