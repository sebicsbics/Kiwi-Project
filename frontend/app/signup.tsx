import { Alert } from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Lock, Mail, Phone, User } from 'lucide-react-native';
import { Input, Button } from '@/components/ui';
import { AuthScreen, AuthLink } from '@/components/AuthScreen';
import { OtpForm } from '@/components/OtpForm';
import { authService } from '@/services/auth';
import { useSingleFlight } from '@/lib/singleFlight';

export default function SignUp() {
  const router = useRouter();
  const once = useSingleFlight();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);

  const validateEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleSignUp = () => once(async () => {
    // Reset errors
    setNameError('');
    setPhoneError('');
    setEmailError('');
    setPasswordError('');
    setConfirmError('');

    if (!fullName.trim()) {
      setNameError('Ingresa tu nombre completo');
      return;
    }
    if (!/^\+?\d{7,15}$/.test(phone.replace(/[\s-]/g, ''))) {
      setPhoneError('Ingresa un teléfono válido');
      return;
    }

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
      setPasswordError('Crea una contraseña');
      return;
    }
    if (password.length < 8) {
      setPasswordError('La contraseña debe tener al menos 8 caracteres');
      return;
    }

    // Validate confirm password
    if (password !== confirmPassword) {
      setConfirmError('Las contraseñas no coinciden');
      return;
    }

    setIsLoading(true);

    try {
      await authService.signUp({
        email: email.trim(),
        password,
        full_name: fullName.trim(),
        phone: phone.replace(/[\s-]/g, ''),
      });
      setOtpSent(true);
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setIsLoading(false);
    }
  });

  if (otpSent) {
    return (
      <AuthScreen title="Confirma tu correo" onBack={() => setOtpSent(false)}>
        {/* On success the session appears and _layout sends the user to /home */}
        <OtpForm
          email={email.trim()}
          onVerify={(code) => authService.verifySignupOtp(email.trim(), code)}
          onResend={() => authService.resendSignupOtp(email.trim())}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Crea tu cuenta" subtitle="El pago queda en custodia hasta que confirmes la entrega. Demo: no se mueve dinero real." onBack={() => router.back()}>
      <Input
        label="Nombre completo"
        icon={User}
        placeholder="Ana Pérez"
        value={fullName}
        onChangeText={(text) => {
          setFullName(text);
          setNameError('');
        }}
        autoComplete="name"
        error={nameError}
      />
      <Input
        label="Teléfono"
        icon={Phone}
        placeholder="70000000"
        value={phone}
        onChangeText={(text) => {
          setPhone(text);
          setPhoneError('');
        }}
        keyboardType="phone-pad"
        autoComplete="tel"
        error={phoneError}
      />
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
      <Input
        label="Repite la contraseña"
        icon={Lock}
        placeholder="La misma contraseña"
        value={confirmPassword}
        onChangeText={(text) => {
          setConfirmPassword(text);
          setConfirmError('');
        }}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        error={confirmError}
      />
      <Button size="lg" onPress={handleSignUp} loading={isLoading}>Crear cuenta</Button>
      <AuthLink text="¿Ya tienes cuenta?" action="Inicia sesión" onPress={() => router.push('/login')} />
    </AuthScreen>
  );
}
