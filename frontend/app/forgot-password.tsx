import { View, Text, Pressable, ScrollView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator } from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Input, Button } from '@/components/ui';
import { AntDesign, FontAwesome } from '@expo/vector-icons';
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
      setEmailError('Porfavor ingrese un email válido');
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

  const handleSocialLogin = (provider: string) => {
    console.log('Login with:', provider);
  };

  return (
    <KeyboardAvoidingView 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1"
    >
      <ScrollView className="flex-1 bg-white">
        <View className="flex-1 px-6 py-12">
          {/* Back Button */}
          <Pressable 
            onPress={() => router.back()}
            className="mb-8"
          >
            <AntDesign name="left" size={24} color="#1A3044" />
          </Pressable>

          {/* Title */}
          <Text className="text-2xl font-bold text-gray-900 mb-2">
            Forgot Password
          </Text>

          {step === 'otp' && (
            <OtpForm
              email={email.trim()}
              conditional
              onVerify={handleVerify}
              onResend={() => authService.requestPasswordReset(email.trim())}
            />
          )}

          {step === 'password' && (
            <View>
              <Text className="text-base text-gray-600 mb-6">Ingresa tu nueva contraseña.</Text>
              <View className="mb-4">
                <Input
                  placeholder="Nueva contraseña"
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    setPasswordError('');
                  }}
                  secureTextEntry
                  error={passwordError}
                />
              </View>
              <Button variant="primary" size="lg" onPress={handleSavePassword} disabled={isLoading}>
                {isLoading ? <ActivityIndicator color="#fff" /> : 'Guardar contraseña'}
              </Button>
            </View>
          )}

          {step === 'email' && (
          <>
          {/* Subtitle */}
          <Text className="text-base text-gray-600 mb-8">
            Enter Email Address
          </Text>

          {/* Email Input */}
          <View className="mb-4">
            <Input
              placeholder="name@gmail.com"
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                setEmailError('');
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              error={emailError}
            />
          </View>

          {/* Back to Login Link */}
          <Pressable 
            onPress={() => router.push('/login')}
            className="mb-6"
          >
            <Text className="text-sm text-primary text-center">
              Back to login in
            </Text>
          </Pressable>

          {/* Send Button */}
          <Button
            variant="primary"
            size="lg"
            onPress={handleSendReset}
            className="mb-6"
            disabled={isLoading}
          >
            {isLoading ? <ActivityIndicator color="#fff" /> : 'Send'}
          </Button>

          {/* Divider */}
          <View className="flex-row items-center mb-6">
            <View className="flex-1 h-px bg-gray-300" />
            <Text className="mx-4 text-sm text-gray-500">Or</Text>
            <View className="flex-1 h-px bg-gray-300" />
          </View>

          {/* Social Login Buttons */}
          <View className="flex-row justify-center gap-4 mb-8">
            <Pressable
              onPress={() => handleSocialLogin('Google')}
              className="w-14 h-14 rounded-full border border-gray-300 items-center justify-center active:bg-gray-100"
            >
              <AntDesign name="google" size={24} color="#DB4437" />
            </Pressable>

            <Pressable
              onPress={() => handleSocialLogin('Facebook')}
              className="w-14 h-14 rounded-full border border-gray-300 items-center justify-center active:bg-gray-100"
            >
              <FontAwesome name="facebook" size={24} color="#1877F2" />
            </Pressable>

            <Pressable
              onPress={() => handleSocialLogin('Apple')}
              className="w-14 h-14 rounded-full border border-gray-300 items-center justify-center active:bg-gray-100"
            >
              <AntDesign name="apple" size={24} color="#000000" />
            </Pressable>
          </View>

          </>
          )}

          {/* Sign Up Link */}
          <View className="flex-row justify-center">
            <Text className="text-gray-600">Don&apos;t have an account? </Text>
            <Pressable onPress={() => router.push('/signup')}>
              <Text className="text-primary font-semibold">Sign up</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}