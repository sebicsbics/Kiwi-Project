import { Alert } from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { Input, Button } from '@/components/ui';
import { AuthScreen, AuthLink } from '@/components/AuthScreen';
import { OtpForm } from '@/components/OtpForm';
import { authService } from '@/services/auth';
import { useSingleFlight } from '@/lib/singleFlight';

export default function ForgotPassword() {
  const router = useRouter();
  const once = useSingleFlight();
  const [step, setStep] = useState<'email' | 'otp' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSendReset = () => once(async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setEmailError('Ingresa un correo válido');
      return;
    }
    setIsLoading(true);
    try {
      await authService.requestPasswordReset(email.trim());
      setStep('otp'); // same outcome whether or not the email exists
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setIsLoading(false);
    }
  });

  // Recovery session lives on an isolated client: abandoning this flow leaves nothing signed in.
  const handleVerify = async (code: string) => {
    await authService.verifyRecoveryOtp(email.trim(), code);
    setStep('password');
  };

  const handleSavePassword = () => once(async () => {
    if (password.length < 8) {
      setPasswordError('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    setIsLoading(true);
    try {
      const { signedIn } = await authService.updatePassword(email.trim(), password);
      // signedIn: the main client now has a session and the layout guard goes to /home.
      if (!signedIn) {
        Alert.alert('Contraseña actualizada', 'Tu contraseña fue cambiada. Inicia sesión con la nueva contraseña.');
        router.replace('/login');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setIsLoading(false);
    }
  });

  return (
    <AuthScreen
      title={step === 'password' ? 'Nueva contraseña' : 'Recupera tu acceso'}
      subtitle={step === 'email' ? 'Escribe tu correo y te enviaremos un código para cambiar la contraseña.' : undefined}
      onBack={() => router.back()}
    >
      {step === 'email' && (
        <>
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
          <Button size="lg" onPress={handleSendReset} loading={isLoading}>Enviar código</Button>
          <AuthLink text="¿La recordaste?" action="Inicia sesión" onPress={() => router.push('/login')} />
        </>
      )}

      {step === 'otp' && (
        <OtpForm
          email={email.trim()}
          conditional
          onVerify={handleVerify}
          onResend={() => authService.requestPasswordReset(email.trim())}
        />
      )}

      {step === 'password' && (
        <>
          <Input
            label="Nueva contraseña"
            icon={Lock}
            placeholder="Mínimo 8 caracteres"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setPasswordError('');
            }}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            error={passwordError}
          />
          <Button size="lg" onPress={handleSavePassword} loading={isLoading}>Guardar contraseña</Button>
        </>
      )}
    </AuthScreen>
  );
}
