import { Stack, useRouter, useSegments } from "expo-router";
import { useState, useEffect } from "react";
import { SplashScreen } from "@/components/shared";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import "./global.css";

function RootLayoutNav() {
  const { isAuthenticated, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    // signup/forgot-password own their multi-step flows: no session exists until the OTP is verified.
    const onPublic = ['login', 'signup', 'forgot-password'].includes(segments[0] ?? '');

    if (!isAuthenticated && !onPublic) {
      router.replace('/login');
    } else if (isAuthenticated && onPublic) {
      router.replace('/home');
    }
  }, [isAuthenticated, isLoading, segments]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}

export default function RootLayout() {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Simulate loading time - show splash for 2 seconds
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  if (isLoading) {
    return <SplashScreen />;
  }

  return (
    <AuthProvider>
      <RootLayoutNav />
    </AuthProvider>
  );
}