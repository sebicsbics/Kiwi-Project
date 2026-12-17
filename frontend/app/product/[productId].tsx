import { Image, ScrollView, useWindowDimensions, View } from 'react-native';
import { useState, useCallback } from 'react';
import { ArrowLeft, Check, CloudOff, Copy, Package } from 'lucide-react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ActionBar, Button, Card, IconButton, ScreenHeader, StageBar, StateView, StatusBadge, Text } from '@/components/ui';
import { useCopy } from '@/lib/useCopy';
import { getContract, photoUrl, ContractServiceError, type Contract } from '@/services/contracts';
import { formatBOB } from '@/utils/money';
import { timeAgo } from '@/utils/dates';
import { enumToLabel } from '@/utils/conditions';
import colors from '@/theme/colors.json';

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row justify-between gap-4 border-t border-line py-3.5">
      <Text className="text-base text-muted">{label}</Text>
      <Text className="flex-1 text-right font-semibold text-base text-ink">{value}</Text>
    </View>
  );
}

export default function ProductDetailScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const { width } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const [photo, setPhoto] = useState(0);
  const { copied, copy } = useCopy();
  const [loaded, setLoaded] = useState<Contract | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Never render a contract that belongs to another productId.
  const contract = loaded?.id === productId ? loaded : null;

  // Refresh on every focus (e.g. coming back from payment or tracking).
  const load = useCallback(() => {
    let active = true;
    setError(null);
    getContract(productId)
      .then((data) => {
        if (!active) return;
        setLoaded(data);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof ContractServiceError ? err.message : 'No se pudo cargar el contrato');
      });
    return () => {
      active = false;
    };
  }, [productId]);
  useFocusEffect(load);

  if (!contract) {
    return (
      <View className="flex-1 bg-surface">
        <ScreenHeader />
        {error ? (
          <StateView icon={CloudOff} title="No pudimos abrir el contrato" message={error} actionLabel="Reintentar" onAction={load} />
        ) : (
          <StateView title="Cargando contrato" />
        )}
      </View>
    );
  }

  // The seller needs the code only while nobody has joined yet.
  const shownCode = contract.status === 'published' ? contract.access_code : undefined;
  const canPay = contract.my_role === 'buyer' && contract.status === 'joined';

  return (
    <View className="flex-1 bg-surface">
      <StatusBar style="dark" />
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="h-80 bg-line">
          {contract.photos.length === 0 ? (
            <View className="flex-1 items-center justify-center">
              <Package size={56} color={colors.faint} strokeWidth={1.5} />
            </View>
          ) : (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onScroll={(e) => setPhoto(Math.round(e.nativeEvent.contentOffset.x / width))}
              scrollEventThrottle={16}
            >
              {contract.photos.map((path, i) => (
                <Image
                  key={path}
                  source={{ uri: photoUrl(path) }}
                  style={{ width, height: 320 }}
                  resizeMode="cover"
                  accessibilityLabel={`Foto ${i + 1} de ${contract.title}`}
                />
              ))}
            </ScrollView>
          )}
          {contract.photos.length > 1 && (
            <View className="absolute bottom-12 right-5 rounded-full bg-ink/70 px-3 py-1">
              <Text className="font-semibold text-xs text-white">{photo + 1}/{contract.photos.length}</Text>
            </View>
          )}
        </View>

        <View className="-mt-8 gap-4 rounded-t-[32px] bg-surface px-5 pb-8 pt-6">
          <View className="flex-row items-center justify-between">
            <StatusBadge status={contract.status} />
            <Text className="text-sm text-muted">{timeAgo(contract.created_at)}</Text>
          </View>
          <View>
            <Text accessibilityRole="header" className="font-display text-2xl text-ink">{contract.title}</Text>
            <Text className="mt-1 font-display text-3xl text-ink">{formatBOB(contract.price_cents)}</Text>
          </View>
          <StageBar status={contract.status} />

          {shownCode && (
            <View className="flex-row items-center gap-3 rounded-3xl bg-ink p-5">
              <View className="flex-1">
                <Text className="text-sm text-white/80">Código para tu comprador</Text>
                <Text selectable className="mt-1 font-display text-xl tracking-widest text-primary-light">{shownCode}</Text>
              </View>
              <IconButton
                icon={copied ? Check : Copy}
                label={copied ? 'Código copiado' : 'Copiar código'}
                onPress={() => copy(shownCode)}
              />
            </View>
          )}

          {contract.description ? (
            <Card>
              <Text accessibilityRole="header" className="mb-2 font-display text-lg text-ink">Descripción</Text>
              <Text className="text-base leading-6 text-muted">{contract.description}</Text>
            </Card>
          ) : null}

          <Card className="pb-1.5">
            <Text accessibilityRole="header" className="mb-3 font-display text-lg text-ink">Detalles</Text>
            <Detail label="Estado del producto" value={(contract.condition && enumToLabel(contract.condition)) || 'Sin indicar'} />
            <Detail label="Vendedor" value={contract.seller_name || 'Sin nombre'} />
            <Detail label="Comprador" value={contract.buyer_name || 'Sin comprador'} />
          </Card>
        </View>
      </ScrollView>

      <View className="absolute left-5" style={{ top: top + 12 }}>
        <IconButton icon={ArrowLeft} label="Volver" onPress={() => router.back()} />
      </View>

      <ActionBar>
        {canPay && (
          <Button size="lg" onPress={() => router.push(`/payment?contractId=${contract.id}`)}>Pagar y proteger la compra</Button>
        )}
        <Button
          variant={canPay ? 'outline' : 'secondary'}
          size={canPay ? 'md' : 'lg'}
          onPress={() => router.push(`/contract-tracking?contractId=${contract.id}`)}
        >
          Ver seguimiento
        </Button>
      </ActionBar>
    </View>
  );
}
