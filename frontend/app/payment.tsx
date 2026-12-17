import { Alert, ScrollView, View } from 'react-native';
import { useState, useCallback, useRef } from 'react';
import { CloudOff, FlaskConical, LockKeyhole, PackageCheck, Wallet, type LucideIcon } from 'lucide-react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { ActionBar, Button, Card, Note, ScreenHeader, SeedMark, StateView, Text } from '@/components/ui';
import { getContract, payContract, ContractServiceError, type Contract } from '@/services/contracts';
import { outcomeUnknown } from '@/utils/contractErrors';
import { useSingleFlight } from '@/lib/singleFlight';
import { contractActions } from '@/utils/contractActions';
import { statusInfo } from '@/utils/contractStatus';
import { formatBOB } from '@/utils/money';
import colors from '@/theme/colors.json';

const STEPS: { icon: LucideIcon; text: string }[] = [
  { icon: LockKeyhole, text: 'Kiwi retiene el monto. El vendedor todavía no lo recibe.' },
  { icon: PackageCheck, text: 'Recibes el producto y confirmas que está bien.' },
  { icon: Wallet, text: 'Liberas los fondos y el vendedor cobra.' },
];

export default function PaymentScreen() {
  const { contractId } = useLocalSearchParams<{ contractId: string }>();
  const [loaded, setLoaded] = useState<Contract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  // After an ambiguous failure (network, 5xx, timeout) the payment may have gone through: no new attempt until a reload succeeds.
  const [unverified, setUnverified] = useState(false);
  const flight = useSingleFlight();
  const latest = useRef(0);
  // Never render a contract that belongs to another route param.
  const contract = loaded?.id === contractId ? loaded : null;

  // Keeps data on screen if a refresh fails; ignores responses older than the last request. Resolves to success.
  const load = useCallback(async (): Promise<boolean> => {
    const request = ++latest.current;
    try {
      const data = await getContract(contractId);
      if (request !== latest.current) return false;
      setLoaded(data);
      setError(null);
      setUnverified(false); // the server state is known again
      return true;
    } catch (err) {
      if (request === latest.current) setError(err instanceof ContractServiceError ? err.message : 'No se pudo cargar el contrato');
      return false;
    }
  }, [contractId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const pay = () =>
    flight(async () => {
      setIsPaying(true);
      try {
        await payContract(contractId);
        Alert.alert('Pago simulado confirmado', 'Los fondos simulados quedaron en custodia.', [
          { text: 'Ver seguimiento', onPress: () => router.replace(`/contract-tracking?contractId=${contractId}`) },
        ]);
      } catch (err) {
        if (outcomeUnknown(err instanceof ContractServiceError ? err.code : undefined)) setUnverified(true);
        Alert.alert('No se pudo pagar', err instanceof ContractServiceError ? err.message : 'Ocurrió un error. Inténtalo de nuevo.');
        // The server decides: show whatever state it is really in.
        await load();
      } finally {
        setIsPaying(false);
      }
    });

  const confirmPay = () =>
    Alert.alert(
      'Confirmar pago simulado',
      'Esto es una demostración: no se mueve dinero real. Los fondos simulados quedarán en custodia de Kiwi.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Confirmar', onPress: pay },
      ]
    );

  const verify = () =>
    flight(async () => {
      await load();
    });

  if (!contract) {
    return (
      <View className="flex-1 bg-surface">
        <ScreenHeader title="Pago simulado" />
        {error ? (
          <StateView icon={CloudOff} title="No pudimos cargar el pago" message={error} actionLabel="Reintentar" onAction={load} />
        ) : (
          <StateView title="Cargando el pago" />
        )}
      </View>
    );
  }

  const canPay = contractActions(contract.my_role, contract.status).pay;

  return (
    <View className="flex-1 bg-surface">
      <ScreenHeader title="Pago simulado" />
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false} contentContainerClassName="gap-4 px-5 pb-8 pt-2">
        <View className="overflow-hidden rounded-[32px] bg-ink p-6">
          <View pointerEvents="none" className="absolute -right-16 -top-16"><SeedMark size={200} opacity={0.18} /></View>
          <Text className="text-sm text-white/80">Total a proteger</Text>
          <Text className="mt-1 font-display text-4xl text-white" numberOfLines={1} adjustsFontSizeToFit>{formatBOB(contract.price_cents)}</Text>
          <View className="mt-6 border-t border-white/15 pt-4">
            <Text className="font-semibold text-base text-white">{contract.title}</Text>
            <Text className="mt-0.5 text-sm text-white/80">Vende {contract.seller_name || 'Sin nombre'}</Text>
          </View>
        </View>

        <Note tone="warning" icon={FlaskConical} title="Es una demostración">No se mueve dinero real en ningún momento.</Note>

        <Card className="gap-4">
          <Text accessibilityRole="header" className="font-display text-lg text-ink">Qué pasa al pagar</Text>
          {STEPS.map(({ icon: Icon, text }) => (
            <View key={text} className="flex-row items-center gap-3">
              <View className="h-10 w-10 items-center justify-center rounded-xl bg-primary-tint">
                <Icon size={20} color={colors.primary.dark} strokeWidth={2} />
              </View>
              <Text className="flex-1 text-base leading-6 text-ink">{text}</Text>
            </View>
          ))}
        </Card>
      </ScrollView>

      <ActionBar>
        {canPay ? (
          <>
            {unverified && (
              <Text className="text-center text-sm text-muted">
                No pudimos confirmar si el pago se realizó. Verifica el estado antes de reintentar.
              </Text>
            )}
            <Button size="lg" onPress={unverified ? verify : confirmPay} loading={isPaying}>
              {unverified ? 'Verificar estado del pago' : 'Confirmar pago simulado'}
            </Button>
          </>
        ) : (
          <>
            <Text className="text-center text-sm text-muted">
              {contract.my_role === 'buyer'
                ? `Este contrato ya no está pendiente de pago (estado: ${statusInfo(contract.status).text}).`
                : 'Solo el comprador puede pagar este contrato.'}
            </Text>
            <Button size="lg" variant="secondary" onPress={() => router.replace(`/contract-tracking?contractId=${contract.id}`)}>
              Ver seguimiento
            </Button>
          </>
        )}
      </ActionBar>
    </View>
  );
}
