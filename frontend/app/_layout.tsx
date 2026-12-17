import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk/700Bold";
import { StatusBar } from "expo-status-bar";
import { SplashScreen } from "@/components/shared";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import colors from "@/theme/colors.json";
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
        contentStyle: { backgroundColor: colors.surface },
      }}
    />
  );
}

export default function RootLayout() {
  const [loaded, fontError] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, SpaceGrotesk_700Bold,
  });

  // A font that fails to load must not block the app: the system font takes over.
  if (!loaded && !fontError) return <SplashScreen />;

  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <RootLayoutNav />
    </AuthProvider>
  );
}
