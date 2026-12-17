import { View, Text, Image, Pressable, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Input, Button } from '@/components/ui';
import { AntDesign, FontAwesome } from '@expo/vector-icons';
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
      setEmailError('Email necesario');
      return;
    }
    if (!validateEmail(email)) {
      setEmailError('Porfavor ingrese un email válido');
      return;
    }

    // Validate password
    if (!password) {
      setPasswordError('Contraseña necesaria');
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

  const handleSocialLogin = (provider: string) => {
    console.log('Login with:', provider);
  };

  if (confirmEmail) {
    return (
      <ScrollView className="flex-1 bg-white">
        <View className="flex-1 px-6 py-12">
          <Text className="text-2xl font-bold text-gray-900 mb-2">Confirma tu email</Text>
          <OtpForm
            email={confirmEmail}
            onVerify={(code) => authService.verifySignupOtp(confirmEmail, code)}
            onResend={() => authService.resendSignupOtp(confirmEmail)}
          />
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView className="flex-1 bg-white">
      <View className="flex-1 px-6 py-12">
        {/* Logo */}
        <View className="items-center mb-8">
          <Image
            source={require('@/assets/images/logo-Kiwi.png')}
            className="w-32 h-32"
            resizeMode="contain"
          />
        </View>

        {/* Title */}
        <Text className="text-2xl font-bold text-center text-gray-900 mb-8">
          Login to your Account
        </Text>

        {/* Email Input */}
        <View className="mb-4">
          <Input
            placeholder="Email"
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

        {/* Password Input */}
        <View className="mb-4">
          <Input
            placeholder="Password"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              setPasswordError('');
            }}
            secureTextEntry
            error={passwordError}
          />
        </View>

        {/* Forgot Password Link */}
        <View className="mb-6">
          <Pressable onPress={() => router.push('/forgot-password')}>
            <Text className="text-sm text-primary text-right">
              ¿olvidaste tu contraseña?
            </Text>
          </Pressable>
        </View>

        {/* Sign In Button */}
        <Button
          variant="primary"
          size="lg"
          onPress={handleLogin}
          className="mb-6"
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            'Sign in'
          )}
        </Button>

        {/* Divider */}
        <View className="flex-row items-center mb-6">
          <View className="flex-1 h-px bg-gray-300" />
          <Text className="mx-4 text-sm text-gray-500">Or sign in with</Text>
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
            onPress={() => handleSocialLogin('Twitter')}
            className="w-14 h-14 rounded-full border border-gray-300 items-center justify-center active:bg-gray-100"
          >
            <AntDesign name="twitter" size={24} color="#1DA1F2" />
          </Pressable>
        </View>

        {/* Sign Up Link */}
        <View className="flex-row justify-center">
          <Text className="text-gray-600">Don&apos;t have an account? </Text>
          <Pressable onPress={() => router.push('/signup')}>
            <Text className="text-primary font-semibold">Sign up</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}