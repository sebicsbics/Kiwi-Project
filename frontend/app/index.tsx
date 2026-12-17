import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { SplashScreen } from '@/components/shared';
import { useAuth } from '@/contexts/AuthContext';

export default function Index() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading) {
      if (isAuthenticated) {
        router.replace('/home');
      } else {
        router.replace('/login');
      }
    }
  }, [isAuthenticated, isLoading]);

  return <SplashScreen />;
}
