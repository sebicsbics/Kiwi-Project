import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator } from 'react-native';
import { useState, useCallback, useRef } from 'react';
import { ArrowLeft, Info } from 'lucide-react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Button } from '@/components/ui';
import { getContract, payContract, ContractServiceError, type Contract } from '@/services/contracts';
import { outcomeUnknown } from '@/utils/contractErrors';
import { useSingleFlight } from '@/lib/singleFlight';
import { contractActions } from '@/utils/contractActions';
import { statusInfo } from '@/utils/contractStatus';
import { formatBOB } from '@/utils/money';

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

  if (!contract && !error) {
    return (
      <View className="flex-1 bg-white items-center justify-center">
        <ActivityIndicator size="large" color="#00B4D8" />
        <Text className="text-gray-600 mt-4">Cargando información de pago...</Text>
      </View>
    );
  }

  if (!contract) {
    return (
      <View className="flex-1 bg-white items-center justify-center px-6">
        <Text className="text-xl font-bold text-gray-900 mb-2">Error</Text>
        <Text className="text-gray-600 text-center mb-6">{error}</Text>
        <Button variant="primary" onPress={() => load()}>
          Reintentar
        </Button>
        <Pressable onPress={() => router.back()} className="py-3">
          <Text className="text-primary font-semibold">Volver</Text>
        </Pressable>
      </View>
    );
  }

  const canPay = contractActions(contract.my_role, contract.status).pay;
  const trackingHref = `/contract-tracking?contractId=${contract.id}` as const;

  return (
    <View className="flex-1 bg-white">
      {/* Header */}
      <View className="pt-12 px-4 pb-4 border-b border-gray-200">
        <View className="flex-row items-center">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver"
            onPress={() => router.back()}
            className="w-10 h-10 rounded-full bg-gray-100 items-center justify-center mr-3"
          >
            <ArrowLeft size={24} color="#1A3044" strokeWidth={2} />
          </Pressable>
          <Text className="text-xl font-bold text-gray-900">Pago simulado (demo)</Text>
        </View>
      </View>

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        {/* Contract Info */}
        <View className="px-6 py-6 border-b border-gray-100">
          <Text className="text-sm text-gray-500 mb-2">Información del Contrato</Text>
          <Text className="text-xl font-bold text-gray-900 mb-3">{contract.title}</Text>
          <View className="flex-row items-center justify-between">
            <Text className="text-sm text-gray-600">Precio:</Text>
            <Text className="text-lg font-bold text-primary">{formatBOB(contract.price_cents)}</Text>
          </View>
        </View>

        <View className="px-6 py-6">
          <View className="bg-yellow-50 rounded-xl p-4 mb-6 flex-row items-start">
            <Info size={20} color="#B45309" strokeWidth={2} />
            <Text className="text-sm text-yellow-900 flex-1 ml-2 leading-5">
              Pago simulado (demo): no se mueve dinero real. Al confirmar, los fondos simulados quedan en custodia de Kiwi
              hasta que recibas el producto y liberes el pago.
            </Text>
          </View>

          {canPay ? (
            <Button
              variant="primary"
              size="lg"
              onPress={unverified ? verify : confirmPay}
              disabled={isPaying}
              className="w-full bg-[#1A3044]"
            >
              {isPaying ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : unverified ? (
                'Verificar estado del pago'
              ) : (
                'Confirmar pago simulado'
              )}
            </Button>
          ) : (
            <View className="bg-gray-50 rounded-xl p-4">
              <Text className="text-base text-gray-900 mb-3">
                {contract.my_role === 'buyer'
                  ? `Este contrato ya no está pendiente de pago (estado: ${statusInfo(contract.status).text}).`
                  : 'Solo el comprador puede pagar este contrato.'}
              </Text>
              <Button variant="primary" onPress={() => router.replace(trackingHref)}>
                Ver seguimiento
              </Button>
            </View>
          )}
          {canPay && unverified && (
            <Text className="text-sm text-gray-600 mt-3 text-center">
              No pudimos confirmar si el pago se realizó. Verifica el estado antes de reintentar.
            </Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
