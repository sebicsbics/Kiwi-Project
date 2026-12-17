import { View, Text, ScrollView, Pressable, Image, Animated, ActivityIndicator, RefreshControl } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { CircleUser, Bell } from 'lucide-react-native';
import { router, useFocusEffect } from 'expo-router';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { listMyTransactions, subscribeToContracts, photoUrl, type MyTransaction } from '@/services/contracts';
import { formatBOB } from '@/utils/money';
import { statusInfo } from '@/utils/contractStatus';
import ProfileSidebar from '@/components/ProfileSidebar';
import { NotificationBadge } from '@/components/NotificationBadge';

// Helper functions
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

// Transaction Card Component
function TransactionCard({ transaction, onPress }: { transaction: MyTransaction; onPress: () => void }) {
  const info = statusInfo(transaction.status);
  const otherPartyInitial = transaction.other_party_name?.[0]?.toUpperCase() || '?';

  return (
    <Pressable 
      onPress={onPress}
      className="bg-white rounded-2xl p-4 mb-3 flex-row items-center shadow-sm active:opacity-70"
    >
      {/* Avatar or Photo */}
      {transaction.main_photo_path ? (
        <Image
          source={{ uri: photoUrl(transaction.main_photo_path) }}
          className="w-12 h-12 rounded-full"
        />
      ) : (
        <View className="w-12 h-12 rounded-full bg-primary items-center justify-center">
          <Text className="text-white text-lg font-bold">{otherPartyInitial}</Text>
        </View>
      )}
      
      {/* Info */}
      <View className="flex-1 ml-3">
        <Text className="text-base font-semibold text-navy mb-1" numberOfLines={1}>
          {transaction.title}
        </Text>
        <View className="flex-row items-center gap-2">
          <Text className="text-xs text-gray-500">
            {formatDate(transaction.created_at)}
          </Text>
          <View className={`px-2 py-1 rounded-full ${info.color}`}>
            <Text className="text-xs text-white font-medium">
              {info.text}
            </Text>
          </View>
        </View>
        <Text className="text-xs text-gray-500 mt-1">
          {transaction.role === 'seller' ? 'Comprador' : 'Vendedor'}: {transaction.other_party_name ?? 'Sin comprador'}
        </Text>
      </View>
      
      {/* Amount */}
      <Text className="text-base font-bold text-primary ml-2">
        {formatBOB(transaction.price_cents)}
      </Text>
    </Pressable>
  );
}

// Bottom Tab Button Component
function TabButton({ 
  icon, 
  label, 
  isActive, 
  onPress 
}: { 
  icon: string; 
  label: string; 
  isActive: boolean; 
  onPress: () => void;
}) {
  const getIconComponent = () => {
    switch (icon) {
      case 'home':
        return <Ionicons name="home" size={24} color={isActive ? '#8BC53F' : '#1A3044'} />;
      case 'transaction':
        return <FontAwesome5 name="exchange-alt" size={20} color={isActive ? '#8BC53F' : '#1A3044'} />;
      case 'more':
        return <Ionicons name="ellipsis-horizontal" size={24} color={isActive ? '#8BC53F' : '#1A3044'} />;
      default:
        return null;
    }
  };

  return (
    <Pressable 
      onPress={onPress}
      className="flex-1 items-center justify-center py-3"
    >
      {getIconComponent()}
      <Text 
        className={`text-xs mt-1 ${isActive ? 'text-primary font-semibold' : 'text-navy opacity-60'}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// Main Home Screen
export default function Home() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('home');
  const [showTransactionForm, setShowTransactionForm] = useState(false);
  const [transactions, setTransactions] = useState<MyTransaction[]>([]);
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [showProfileSidebar, setShowProfileSidebar] = useState(false);
  
  const cardMargin = useRef(new Animated.Value(0)).current;
  const cardRadius = useRef(new Animated.Value(0)).current;
  const state1Opacity = useRef(new Animated.Value(1)).current;
  const state2Opacity = useRef(new Animated.Value(0)).current;

  // Load transactions
  // Focus, realtime and pull-to-refresh can overlap: only the latest request may touch state.
  const latestRequest = useRef(0);
  const loadTransactions = async () => {
    const id = ++latestRequest.current;
    try {
      const data = await listMyTransactions();
      if (id !== latestRequest.current) return;
      setTransactions(data);
      setLoadError(false);
    } catch (error) {
      console.error('Error loading transactions:', error);
      if (id === latestRequest.current) setLoadError(true); // data already on screen is kept
    } finally {
      if (id === latestRequest.current) {
        setIsLoadingTransactions(false);
        setIsRefreshing(false);
      }
    }
  };

  // Refresh transactions when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      loadTransactions();
    }, [])
  );

  // Realtime: any change to my contracts (RLS-filtered) triggers a silent reload.
  useEffect(() => subscribeToContracts(() => loadTransactions()), []);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadTransactions();
  };

  const handleTransactionPress = (transaction: MyTransaction) => {
    router.push(`/product/${transaction.id}`);
  };

  useEffect(() => {
    Animated.parallel([
      // Fade out the current state
      Animated.timing(state1Opacity, {
        toValue: showTransactionForm ? 0 : 1,
        duration: 300,
        useNativeDriver: true,
      }),
      // Fade in the new state
      Animated.timing(state2Opacity, {
        toValue: showTransactionForm ? 1 : 0,
        duration: 300,
        useNativeDriver: true,
      }),
      // Animate card properties
      Animated.timing(cardMargin, {
        toValue: showTransactionForm ? 24 : 0,
        duration: 300,
        useNativeDriver: false,
      }),
      Animated.timing(cardRadius, {
        toValue: showTransactionForm ? 24 : 0,
        duration: 300,
        useNativeDriver: false,
      }),
    ]).start();
  }, [showTransactionForm]);

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <ProfileSidebar 
        visible={showProfileSidebar} 
        onClose={() => setShowProfileSidebar(false)} 
      />
      
      <View className="flex-1">
        {/* Header - Both states rendered, controlled by opacity */}
        <View className="relative">
          {/* State 1: Green background covering header (Iniciar nueva transacción) */}
          <Animated.View 
            style={{ 
              opacity: state1Opacity,
              position: showTransactionForm ? 'absolute' : 'relative',
              width: '100%',
              zIndex: showTransactionForm ? 0 : 1,
            }}
            pointerEvents={showTransactionForm ? 'none' : 'auto'}
          >
            <LinearGradient
              colors={['#8BC53F', '#A8DA63']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              className="pt-2 pb-6"
            >
              {/* Top Bar */}
              <View className="flex-row items-center justify-between px-6 pb-6">
                {/* User Info - Left */}
                <Pressable 
                  accessibilityRole="button"
                  accessibilityLabel="Abrir perfil"
                  onPress={() => setShowProfileSidebar(true)}
                  className="flex-row items-center gap-2"
                >
                  <CircleUser size={28} color="#FFFFFF" strokeWidth={2} />
                  <Text className="text-white font-semibold text-base">
                    {user?.full_name || 'Usuario'}
                  </Text>
                </Pressable>

                {/* Notification Bell - Right */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Notificaciones"
                  onPress={() => router.push('/notifications')}
                  className="relative w-10 h-10 rounded-full bg-white/20 items-center justify-center active:opacity-70"
                >
                  <Bell size={24} color="#FFFFFF" strokeWidth={2} />
                  <NotificationBadge />
                </Pressable>
              </View>

              {/* Logo - Center */}
              <View className="items-center pb-4">
                <Image
                  source={require('@/assets/images/logo-Kiwi-contrast.png')}
                  className="w-20 h-20"
                  resizeMode="contain"
                />
              </View>

              {/* Title and Subtitle */}
              <View className="px-6 pb-6">
                <Text className="text-2xl font-bold text-white text-center mb-2">
                  Compra y vende de forma segura
                </Text>
                <Text className="text-sm text-white text-center opacity-90 leading-5">
                  Realiza transacciones con un proceso 100% seguro entre tú y tus socios
                </Text>
              </View>

              {/* Action Button */}
              <View className="px-6">
                <Pressable 
                  className="bg-white rounded-full py-4 px-6 shadow-lg active:opacity-90"
                  onPress={() => setShowTransactionForm(!showTransactionForm)}
                >
                  <Text className="text-center font-semibold text-base text-navy">
                    Iniciar nueva transacción
                  </Text>
                </Pressable>
              </View>
            </LinearGradient>
          </Animated.View>

          {/* State 2: White header with green card below (Sell / Buy) */}
          <Animated.View 
            style={{ 
              opacity: state2Opacity,
              position: !showTransactionForm ? 'absolute' : 'relative',
              width: '100%',
              zIndex: showTransactionForm ? 1 : 0,
            }}
            pointerEvents={!showTransactionForm ? 'none' : 'auto'}
          >
            {/* Top Bar with white background */}
            <View className="bg-white pt-2 pb-6">
              <View className="flex-row items-center justify-between px-6 pb-6">
                {/* Profile Icon - Left */}
                <Pressable 
                  accessibilityRole="button"
                  accessibilityLabel="Abrir perfil"
                  className="p-2"
                  onPress={() => setShowProfileSidebar(true)}
                >
                  <CircleUser size={28} color="#1A3044" strokeWidth={2} />
                </Pressable>

                {/* Logo - Center */}
                <Image
                  source={require('@/assets/images/logo-Kiwi.png')}
                  className="w-20 h-20"
                  resizeMode="contain"
                />

                {/* Notification Icon - Right */}
                <Pressable className="p-2">
                  <Ionicons name="notifications-outline" size={28} color="#1A3044" />
                </Pressable>
              </View>

              {/* Animated Gradient Card */}
              <Animated.View
                style={{
                  marginHorizontal: cardMargin,
                  borderRadius: cardRadius,
                  overflow: 'hidden',
                }}
              >
                <LinearGradient
                  colors={['#8BC53F', '#A8DA63']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 0, y: 1 }}
                  className="pb-6"
                >
                  {/* Title and Subtitle */}
                  <View className="px-6 pt-6 pb-6">
                    <Text className="text-2xl font-bold text-white text-center mb-2">
                      Compra y vende de forma segura
                    </Text>
                    <Text className="text-sm text-white text-center opacity-90 leading-5">
                      Realiza transacciones con un proceso 100% seguro entre tú y tus socios
                    </Text>
                  </View>

                  {/* Sell and Buy Buttons */}
                  <View className="px-6 mb-4">
                    <View className="flex-row gap-3">
                      <Pressable 
                        className="flex-1 bg-white rounded-2xl py-3.5 active:opacity-90"
                        onPress={() => router.push('/create-listing')}
                      >
                        <Text className="text-center font-semibold text-base text-navy">
                          Sell
                        </Text>
                      </Pressable>
                      <Pressable 
                        className="flex-1 bg-white rounded-2xl py-3.5 active:opacity-90"
                        onPress={() => router.push('/scan-or-enter-code')}
                      >
                        <Text className="text-center font-semibold text-base text-navy">
                          Buy
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  {/* Action Button */}
                  <View className="px-6">
                    <Pressable 
                      className="bg-navy rounded-full py-4 px-6 shadow-lg active:opacity-90"
                      onPress={() => setShowTransactionForm(!showTransactionForm)}
                    >
                      <Text className="text-center font-semibold text-base text-white">
                        Iniciar nueva transacción
                      </Text>
                    </Pressable>
                  </View>
                </LinearGradient>
              </Animated.View>
            </View>
          </Animated.View>
        </View>

        {/* Main Content */}
        <ScrollView 
          className="flex-1 pt-6"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              colors={['#8BC53F']}
              tintColor="#8BC53F"
            />
          }
        >

          {/* Last Transactions Section */}
          <View className="px-6">
            {/* Section Header */}
            <View className="flex-row items-center justify-between mb-4">
              <Text className="text-lg font-bold text-navy">
                Mis transacciones
              </Text>
              {transactions.length > 3 && (
                <Pressable>
                  <Text className="text-primary font-semibold">
                    Ver todo
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Loading State */}
            {isLoadingTransactions ? (
              <View className="py-12 items-center">
                <ActivityIndicator size="large" color="#8BC53F" />
                <Text className="text-gray-500 mt-4">Cargando transacciones...</Text>
              </View>
            ) : transactions.length === 0 && loadError ? (
              <View className="bg-white rounded-2xl p-8 items-center">
                <Text className="text-gray-600 text-center text-base">
                  No se pudieron cargar las transacciones
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reintentar"
                  onPress={() => {
                    setIsLoadingTransactions(true);
                    loadTransactions();
                  }}
                  className="mt-4 px-6 py-3 bg-primary rounded-xl"
                >
                  <Text className="text-white font-semibold">Reintentar</Text>
                </Pressable>
              </View>
            ) : transactions.length === 0 ? (
              /* Empty State */
              <View className="bg-white rounded-2xl p-8 items-center">
                <Ionicons name="receipt-outline" size={48} color="#9CA3AF" />
                <Text className="text-gray-600 text-center mt-4 text-base">
                  No tienes transacciones aún
                </Text>
                <Text className="text-gray-500 text-center mt-2 text-sm">
                  Comienza comprando o vendiendo un producto
                </Text>
              </View>
            ) : (
              /* Transaction Cards */
              transactions.slice(0, 5).map((transaction) => (
                <TransactionCard 
                  key={transaction.id} 
                  transaction={transaction}
                  onPress={() => handleTransactionPress(transaction)}
                />
              ))
            )}
          </View>

          {/* Bottom spacing */}
          <View className="h-20" />
        </ScrollView>

        {/* Bottom Navigation */}
        <View className="bg-white border-t border-gray-200">
          <View className="flex-row">
            <TabButton
              icon="home"
              label="Home"
              isActive={activeTab === 'home'}
              onPress={() => setActiveTab('home')}
            />
            <TabButton
              icon="transaction"
              label="Transaction"
              isActive={activeTab === 'transaction'}
              onPress={() => setActiveTab('transaction')}
            />
            <TabButton
              icon="more"
              label="More"
              isActive={activeTab === 'more'}
              onPress={() => setActiveTab('more')}
            />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}