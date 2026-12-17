import { Alert, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { useState, useEffect, useCallback, useRef } from 'react';
import {
  BadgeCheck, Bell, CheckCheck, CloudOff, Handshake, LockKeyhole, LogOut, PackageCheck, TriangleAlert, Truck, Undo2, type LucideIcon,
} from 'lucide-react-native';
import { router, useFocusEffect } from 'expo-router';
import { IconButton, ScreenHeader, StateView, Text } from '@/components/ui';
import { notificationsService, type Notification } from '@/services/notifications';
import { useAuth } from '@/contexts/AuthContext';
import { timeAgo } from '@/utils/dates';
import colors from '@/theme/colors.json';

// Types come from notify_on_event (migrations 06 and 08).
const LOOK: Record<string, { icon: LucideIcon; box: string; color: string }> = {
  joined: { icon: Handshake, box: 'bg-info-tint', color: colors.info.DEFAULT },
  left: { icon: LogOut, box: 'bg-surface', color: colors.muted },
  funded: { icon: LockKeyhole, box: 'bg-info-tint', color: colors.info.DEFAULT },
  shipped: { icon: Truck, box: 'bg-violet-tint', color: colors.violet.DEFAULT },
  received: { icon: PackageCheck, box: 'bg-primary-tint', color: colors.primary.dark },
  completed: { icon: BadgeCheck, box: 'bg-primary-tint', color: colors.primary.dark },
  disputed: { icon: TriangleAlert, box: 'bg-danger-tint', color: colors.danger.DEFAULT },
  refunded: { icon: Undo2, box: 'bg-warning-tint', color: colors.warning.DEFAULT },
};
const DEFAULT_LOOK = { icon: Bell, box: 'bg-surface', color: colors.muted };

function NotificationCard({ notification, onPress }: { notification: Notification; onPress: () => void }) {
  const { icon: Icon, box, color } = LOOK[notification.type] ?? DEFAULT_LOOK;
  const unread = !notification.read_at;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Sin leer. ' : ''}${notification.title}. ${notification.message}`}
      onPress={onPress}
      className={`mx-5 mb-3 flex-row gap-3 rounded-3xl border p-4 active:opacity-80 ${unread ? 'border-primary bg-white' : 'border-line bg-white'}`}
    >
      <View className={`h-11 w-11 items-center justify-center rounded-2xl ${box}`}>
        <Icon size={20} color={color} strokeWidth={2} />
      </View>
      <View className="flex-1">
        <View className="flex-row items-center gap-2">
          <Text className="flex-1 font-semibold text-base text-ink">{notification.title}</Text>
          {unread && <View className="h-2 w-2 rounded-full bg-primary" />}
        </View>
        <Text className="mt-0.5 text-sm leading-5 text-muted">{notification.message}</Text>
        <Text className="mt-2 text-xs text-muted">{timeAgo(notification.created_at)}</Text>
      </View>
    </Pressable>
  );
}

export default function NotificationsScreen() {
  const { user } = useAuth();
  const uid = user?.id;
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  // Keeps the list on screen if a refresh fails; ignores responses older than the last request.
  const load = useCallback(async (isRefresh = false) => {
    const request = ++latest.current;
    if (isRefresh) setIsRefreshing(true);
    try {
      const data = await notificationsService.list();
      if (request !== latest.current) return;
      setNotifications(data);
      setError(null);
    } catch (err: any) {
      if (request === latest.current) setError(err.message);
    } finally {
      if (request === latest.current) setIsRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    if (!uid) return;
    return notificationsService.subscribe(uid, () => load());
  }, [uid, load]);

  const handleNotificationPress = (notification: Notification) => {
    // Marking as read is best effort and must never block navigation.
    if (!notification.read_at) {
      const readAt = new Date().toISOString();
      notificationsService
        .markRead(notification.id)
        .then(() =>
          setNotifications(prev => prev && prev.map(n => (n.id === notification.id ? { ...n, read_at: readAt } : n)))
        )
        .catch(() => {});
    }
    if (notification.contract_id) router.push(`/contract-tracking?contractId=${notification.contract_id}`);
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsService.markAllRead();
      const readAt = new Date().toISOString();
      setNotifications(prev => prev && prev.map(n => ({ ...n, read_at: n.read_at ?? readAt })));
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const unreadCount = (notifications ?? []).filter(n => !n.read_at).length;

  return (
    <View className="flex-1 bg-surface">
      <ScreenHeader
        title="Notificaciones"
        right={unreadCount > 0 ? <IconButton icon={CheckCheck} label="Marcar todas como leídas" onPress={handleMarkAllRead} /> : undefined}
      />
      {!notifications ? (
        error ? (
          <StateView icon={CloudOff} title="No pudimos cargar tus notificaciones" message={error} actionLabel="Reintentar" onAction={() => load()} />
        ) : (
          <StateView title="Cargando notificaciones" />
        )
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(n) => String(n.id)}
          renderItem={({ item }) => <NotificationCard notification={item} onPress={() => handleNotificationPress(item)} />}
          ListHeaderComponent={
            unreadCount > 0 ? <Text className="px-5 pb-3 text-sm text-muted">{unreadCount} sin leer</Text> : null
          }
          ListEmptyComponent={
            <StateView icon={Bell} title="Sin notificaciones" message="Aquí verás los cambios de tus compras y ventas." />
          }
          contentContainerStyle={{ paddingTop: 8, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => load(true)} colors={[colors.primary.dark]} tintColor={colors.primary.DEFAULT} />
          }
        />
      )}
    </View>
  );
}
