import { View, Text } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { notificationsService } from '@/services/notifications';
import { useAuth } from '@/contexts/AuthContext';

export function NotificationBadge() {
  const { user } = useAuth();
  const uid = user?.id;
  const [unreadCount, setUnreadCount] = useState(0);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const count = await notificationsService.unreadCount();
      if (request === latest.current) setUnreadCount(count);
    } catch {
      // keep the last known count
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  // Realtime covers new notifications and reads made elsewhere (no polling).
  useEffect(() => {
    latest.current++; // drop in-flight responses of the previous user
    setUnreadCount(0);
    if (!uid) return;
    refresh();
    return notificationsService.subscribe(uid, refresh);
  }, [uid, refresh]);

  if (unreadCount === 0) return null;

  return (
    <View className="absolute -top-1 -right-1 bg-red-500 rounded-full min-w-5 h-5 items-center justify-center px-1">
      <Text className="text-white text-xs font-bold">
        {unreadCount > 9 ? '9+' : unreadCount}
      </Text>
    </View>
  );
}
