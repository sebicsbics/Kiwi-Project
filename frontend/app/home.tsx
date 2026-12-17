import { FlatList, Image, Pressable, RefreshControl, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell, CloudOff, Package, QrCode, ReceiptText, ShieldCheck, Tag, type LucideIcon } from 'lucide-react-native';
import { router, useFocusEffect } from 'expo-router';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { listMyTransactions, subscribeToContracts, photoUrl, type MyTransaction } from '@/services/contracts';
import { formatBOB } from '@/utils/money';
import { timeAgo } from '@/utils/dates';
import { custodyCents } from '@/utils/contractStatus';
import { SeedMark, StageBar, StateView, StatusBadge, Text } from '@/components/ui';
import ProfileSheet from '@/components/ProfileSheet';
import { NotificationBadge } from '@/components/NotificationBadge';
import colors from '@/theme/colors.json';

type Filter = 'all' | 'buyer' | 'seller';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'buyer', label: 'Compras' },
  { id: 'seller', label: 'Ventas' },
];

function TransactionCard({ transaction, onPress }: { transaction: MyTransaction; onPress: () => void }) {
  const selling = transaction.role === 'seller';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="mx-5 mb-3 rounded-3xl border border-line bg-white p-4 active:bg-surface"
    >
      <View className="flex-row items-center gap-3">
        {transaction.main_photo_path ? (
          <Image source={{ uri: photoUrl(transaction.main_photo_path) }} className="h-14 w-14 rounded-2xl bg-surface" />
        ) : (
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-surface">
            <Package size={24} color={colors.muted} strokeWidth={1.75} />
          </View>
        )}
        <View className="flex-1">
          <Text className="font-semibold text-base text-ink" numberOfLines={1}>{transaction.title}</Text>
          <Text className="mt-0.5 text-sm text-muted" numberOfLines={1}>
            {selling ? 'Vendes' : 'Compras'} · {transaction.other_party_name ?? 'Sin comprador'}
          </Text>
          <Text className="mt-0.5 text-xs text-muted">{timeAgo(transaction.created_at)}</Text>
        </View>
      </View>
      <View className="mb-3 mt-4 flex-row items-center justify-between">
        <StatusBadge status={transaction.status} />
        <Text className="font-display text-lg text-ink">{formatBOB(transaction.price_cents)}</Text>
      </View>
      <StageBar status={transaction.status} />
    </Pressable>
  );
}

function ActionTile({ icon: Icon, title, text, primary, onPress }: {
  icon: LucideIcon; title: string; text: string; primary?: boolean; onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${text}`}
      onPress={onPress}
      className={`flex-1 rounded-3xl p-4 ${primary ? 'bg-primary active:bg-primary-light' : 'border border-white/15 bg-white/10 active:bg-white/20'}`}
    >
      <Icon size={24} color={primary ? colors.ink : colors.primary.light} strokeWidth={2} />
      <Text className={`mt-5 font-display text-lg ${primary ? 'text-ink' : 'text-white'}`}>{title}</Text>
      <Text className={`text-sm ${primary ? 'text-ink' : 'text-white/80'}`}>{text}</Text>
    </Pressable>
  );
}

export default function Home() {
  const { user } = useAuth();
  const { top, bottom } = useSafeAreaInsets();
  const [filter, setFilter] = useState<Filter>('all');
  const [transactions, setTransactions] = useState<MyTransaction[]>([]);
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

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

  const visible = transactions.filter((t) => filter === 'all' || t.role === filter);
  const name = user?.full_name || user?.email || '';
  const unknownTotal = isLoadingTransactions || (loadError && transactions.length === 0);

  const header = (
    <>
      <LinearGradient
        colors={[colors.ink, colors.navy.DEFAULT]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ paddingTop: top + 12, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' }}
      >
        <View pointerEvents="none" className="absolute -right-20 -top-6">
          <SeedMark size={260} opacity={0.16} />
        </View>
        <View className="px-5 pb-6">
          <View className="flex-row items-center justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Abrir perfil"
              onPress={() => setShowProfile(true)}
              className="min-h-11 flex-1 flex-row items-center gap-3 pr-4 active:opacity-70"
            >
              <View className="h-11 w-11 items-center justify-center rounded-full bg-primary">
                <Text className="font-display text-lg text-ink">{name[0]?.toUpperCase()}</Text>
              </View>
              <Text className="flex-1 font-semibold text-base text-white" numberOfLines={1}>Hola, {name.split(' ')[0]}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notificaciones"
              onPress={() => router.push('/notifications')}
              className="h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-white/10 active:bg-white/20"
            >
              <Bell size={20} color="#FFFFFF" strokeWidth={2} />
              <NotificationBadge />
            </Pressable>
          </View>

          <View className="mt-8 flex-row items-center gap-2">
            <ShieldCheck size={16} color={colors.primary.light} strokeWidth={2.25} />
            <Text className="font-medium text-sm text-white/80">Custodia simulada · compras y ventas</Text>
          </View>
          <Text className="mt-1 font-display text-4xl text-white" numberOfLines={1} adjustsFontSizeToFit>
            {unknownTotal ? '—' : formatBOB(custodyCents(transactions))}
          </Text>

          <View className="mt-7 flex-row gap-3">
            <ActionTile primary icon={Tag} title="Vender" text="Publica un producto" onPress={() => router.push('/create-listing')} />
            <ActionTile icon={QrCode} title="Comprar" text="Usa un código o QR" onPress={() => router.push('/scan-or-enter-code')} />
          </View>
        </View>
      </LinearGradient>

      <Text accessibilityRole="header" className="px-5 pt-7 font-display text-xl text-ink">Mis transacciones</Text>
      <View className="flex-row gap-2 px-5 pb-4 pt-3">
        {FILTERS.map(({ id, label }) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === id }}
            onPress={() => setFilter(id)}
            className={`min-h-11 justify-center rounded-full px-4 ${filter === id ? 'bg-ink' : 'border border-line bg-white active:bg-surface'}`}
          >
            <Text className={`font-semibold text-sm ${filter === id ? 'text-white' : 'text-muted'}`}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );

  const empty = isLoadingTransactions ? (
    <StateView title="Cargando transacciones" />
  ) : loadError && transactions.length === 0 ? (
    <StateView
      icon={CloudOff}
      title="No se pudieron cargar las transacciones"
      message="Revisa tu conexión e inténtalo de nuevo."
      actionLabel="Reintentar"
      onAction={() => {
        setIsLoadingTransactions(true);
        loadTransactions();
      }}
    />
  ) : transactions.length === 0 ? (
    <StateView icon={ReceiptText} title="Aún no tienes transacciones" message="Publica un producto o únete con el código de un vendedor." />
  ) : (
    <StateView icon={ReceiptText} title={filter === 'buyer' ? 'Aún no tienes compras' : 'Aún no tienes ventas'} />
  );

  return (
    <View className="flex-1 bg-surface">
      <StatusBar style="light" />
      <ProfileSheet visible={showProfile} onClose={() => setShowProfile(false)} />
      <FlatList
        data={visible}
        keyExtractor={(t) => t.id}
        renderItem={({ item }) => <TransactionCard transaction={item} onPress={() => handleTransactionPress(item)} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottom + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[colors.primary.dark]}
            tintColor={colors.primary.DEFAULT}
            progressViewOffset={top}
          />
        }
      />
    </View>
  );
}
