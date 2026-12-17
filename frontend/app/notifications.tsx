import { View, Text, ScrollView, Pressable, ActivityIndicator, RefreshControl, Alert } from 'react-native';
import { useState, useEffect, useCallback, useRef } from 'react';
import { ArrowLeft, Bell } from 'lucide-react-native';
import { router, useFocusEffect } from 'expo-router';
import { Button } from '@/components/ui';
import { notificationsService, type Notification } from '@/services/notifications';
import { useAuth } from '@/contexts/AuthContext';

// Helper to format date
const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);

  if (diffHours < 1) return 'Hace unos minutos';
  if (diffHours < 24) return `Hace ${diffHours}h`;
  if (diffDays < 7) return `Hace ${diffDays}d`;
  
  return date.toLocaleDateString('es-BO', { day: 'numeric', month: 'short' });
};

// Types come from notify_on_event (migrations 06 and 08).
const getNotificationStyle = (type: string): { icon: string; color: string } => {
  switch (type) {
    case 'joined':
      return { icon: '🤝', color: 'bg-blue-500' };
    case 'left':
      return { icon: '👋', color: 'bg-gray-500' };
    case 'funded':
      return { icon: '🔒', color: 'bg-blue-500' };
    case 'shipped':
      return { icon: '📦', color: 'bg-purple-500' };
    case 'received':
      return { icon: '✅', color: 'bg-green-500' };
    case 'completed':
      return { icon: '💸', color: 'bg-primary' };
    case 'disputed':
      return { icon: '⚠️', color: 'bg-red-500' };
    case 'refunded':
      return { icon: '↩️', color: 'bg-orange-500' };
    default:
      return { icon: '🔔', color: 'bg-gray-500' };
  }
};

// Notification Card Component
function NotificationCard({ 
  notification, 
  onPress 
}: { 
  notification: Notification; 
  onPress: () => void;
}) {
  const style = getNotificationStyle(notification.type);

  return (
    <Pressable
      onPress={onPress}
      className={`bg-white rounded-xl p-4 mb-3 border ${
        notification.read_at ? 'border-gray-200' : 'border-primary/30 bg-primary/5'
      } active:opacity-70`}
    >
      <View className="flex-row">
        {/* Icon */}
        <View className={`w-10 h-10 rounded-full ${style.color} items-center justify-center mr-3`}>
          <Text className="text-xl">{style.icon}</Text>
        </View>

        {/* Content */}
        <View className="flex-1">
          <View className="flex-row items-start justify-between mb-1">
            <Text className={`text-base flex-1 ${
              notification.read_at ? 'text-gray-900' : 'text-gray-900 font-semibold'
            }`}>
              {notification.title}
            </Text>
            {!notification.read_at && (
              <View className="w-2 h-2 rounded-full bg-primary ml-2 mt-1.5" />
            )}
          </View>
          
          <Text className="text-sm text-gray-600 mb-2 leading-5">
            {notification.message}
          </Text>
          
          <Text className="text-xs text-gray-400 text-right">
            {formatDate(notification.created_at)}
          </Text>
        </View>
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

  if (!notifications && !error) {
    return (
      <View className="flex-1 bg-gray-50 items-center justify-center">
        <ActivityIndicator size="large" color="#00B4D8" />
        <Text className="text-gray-600 mt-4">Cargando notificaciones...</Text>
      </View>
    );
  }

  const unreadCount = (notifications ?? []).filter(n => !n.read_at).length;

  return (
    <View className="flex-1 bg-gray-50">
      {/* Header */}
      <View className="pt-12 px-4 pb-4 bg-white border-b border-gray-200">
        <View className="flex-row items-center justify-between mb-3">
          <View className="flex-row items-center">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Volver"
              onPress={() => router.back()}
              className="w-10 h-10 rounded-full bg-gray-100 items-center justify-center mr-3"
            >
              <ArrowLeft size={24} color="#1A3044" strokeWidth={2} />
            </Pressable>
            <Text className="text-xl font-bold text-gray-900">
              Notificaciones
            </Text>
          </View>
          
          {unreadCount > 0 && (
            <Pressable
              onPress={handleMarkAllRead}
              className="px-3 py-1.5 bg-primary/10 rounded-full active:opacity-70"
            >
              <Text className="text-sm font-semibold text-primary">
                Marcar todas leídas
              </Text>
            </Pressable>
          )}
        </View>

        {unreadCount > 0 && (
          <Text className="text-sm text-gray-600">
            {unreadCount} {unreadCount === 1 ? 'notificación nueva' : 'notificaciones nuevas'}
          </Text>
        )}
      </View>

      {!notifications ? (
        <View className="flex-1 items-center justify-center px-6">
          <Bell size={48} color="#9CA3AF" strokeWidth={1.5} />
          <Text className="text-lg font-semibold text-gray-900 mt-4 mb-2">
            Error al cargar
          </Text>
          <Text className="text-gray-600 text-center mb-6">{error}</Text>
          <Button variant="primary" onPress={() => load()}>
            Reintentar
          </Button>
        </View>
      ) : notifications.length === 0 ? (
        <View className="flex-1 items-center justify-center px-6">
          <Bell size={64} color="#9CA3AF" strokeWidth={1.5} />
          <Text className="text-xl font-bold text-gray-900 mt-6 mb-2">
            Sin notificaciones
          </Text>
          <Text className="text-gray-600 text-center">
            Aquí aparecerán las actualizaciones de tus contratos
          </Text>
        </View>
      ) : (
        <ScrollView
          className="flex-1 px-4 pt-4"
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => load(true)}
              tintColor="#00B4D8"
            />
          }
        >
          {notifications.map(notification => (
            <NotificationCard
              key={notification.id}
              notification={notification}
              onPress={() => handleNotificationPress(notification)}
            />
          ))}
          
          <View className="h-6" />
        </ScrollView>
      )}
    </View>
  );
}