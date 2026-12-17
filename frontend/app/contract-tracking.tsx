import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { useState, useCallback, useRef } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Button, Input } from '@/components/ui';
import {
  getContract, subscribeToContracts, confirmShipment, confirmReceipt, leaveContract, openDispute, releaseFunds,
  ContractServiceError, type Contract,
} from '@/services/contracts';
import { useSingleFlight } from '@/lib/singleFlight';
import { contractActions, timelineStates, disputeReasonProblem, type StepState } from '@/utils/contractActions';
import { statusInfo } from '@/utils/contractStatus';
import { outcomeUnknown } from '@/utils/contractErrors';
import { formatBOB } from '@/utils/money';

interface TimelineStep {
  id: string;
  title: string;
  description: string;
}

const TIMELINE_STEPS: TimelineStep[] = [
  { id: 'created', title: 'Creado', description: 'El vendedor publicó el producto.' },
  { id: 'paid', title: 'Pagado', description: 'El pago simulado está en custodia de Kiwi.' },
  { id: 'shipped', title: 'Enviado', description: 'El vendedor despachó el producto.' },
  {
    id: 'received',
    title: 'Recepción confirmada',
    description: 'El comprador confirmó que recibió el producto. Los fondos todavía no se liberaron.',
  },
  {
    id: 'released',
    title: 'Fondos liberados',
    description: 'El comprador liberó los fondos al vendedor y el contrato se completó.',
  },
];

// Timeline Step Component
function TimelineStepItem({ 
  step, 
  index,
  state, 
  isLast 
}: { 
  step: TimelineStep; 
  index: number;
  state: StepState; 
  isLast: boolean;
}) {
  return (
    <View className="flex-row">
      {/* Icon Column */}
      <View className="items-center mr-4">
        {/* Icon */}
        {state === 'completed' ? (
          <View className="w-10 h-10 rounded-full bg-green-500 items-center justify-center">
            <CheckCircle2 size={24} color="#FFFFFF" strokeWidth={2.5} />
          </View>
        ) : (
          <View 
            className={`w-10 h-10 rounded-full items-center justify-center ${
              state === 'active' ? 'bg-primary' : 'bg-gray-300'
            }`}
          >
            <Text 
              className={`text-lg font-bold ${
                state === 'active' ? 'text-white' : 'text-gray-500'
              }`}
            >
              {index + 1}
            </Text>
          </View>
        )}

        {/* Connector Line */}
        {!isLast && (
          <View 
            className={`w-0.5 flex-1 my-2 ${
              state === 'completed' ? 'bg-green-500' : 'bg-gray-300'
            }`}
            style={{ minHeight: 40 }}
          />
        )}
      </View>

      {/* Content Column */}
      <View className="flex-1 pb-8">
        <Text 
          className={`text-lg mb-1 ${
            state === 'pending' ? 'text-gray-500' : 'text-gray-900 font-semibold'
          }`}
        >
          {step.title}
        </Text>
        <Text 
          className={`text-sm leading-5 ${
            state === 'pending' ? 'text-gray-400' : 'text-gray-600'
          }`}
        >
          {step.description}
        </Text>
      </View>
    </View>
  );
}

export default function ContractTrackingScreen() {
  const { contractId } = useLocalSearchParams<{ contractId: string }>();
  const [loaded, setLoaded] = useState<Contract | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [reason, setReason] = useState('');
  // An action failed ambiguously and the reload failed too: no action button until a load succeeds.
  const [unverified, setUnverified] = useState(false);
  const flight = useSingleFlight();
  const latest = useRef(0);
  // Never render a contract that belongs to another route param.
  const contract = loaded?.id === contractId ? loaded : null;

  // Keeps data on screen if a refresh fails; ignores responses older than the last request.
  const load = useCallback(async () => {
    const request = ++latest.current;
    try {
      const data = await getContract(contractId);
      if (request !== latest.current) return;
      setLoaded(data);
      setError(null);
      setUnverified(false);
    } catch (err) {
      if (request !== latest.current) return;
      setError(err instanceof ContractServiceError ? err.message : 'No se pudo cargar el contrato');
      // Access lost (e.g. a leave whose reply never arrived): stop showing a contract that is no longer ours.
      if (err instanceof ContractServiceError && err.code === 'P0002') setLoaded(null);
    }
  }, [contractId]);

  // Refresh on focus plus realtime while focused; cleaned up on blur/unmount.
  useFocusEffect(
    useCallback(() => {
      load();
      return subscribeToContracts(load);
    }, [load])
  );

  // After any outcome (even an error) refetch: the server decides the state.
  const run = (action: () => Promise<void>, onSuccess: () => unknown = load) =>
    flight(async () => {
      setIsProcessing(true);
      try {
        await action();
        await onSuccess();
      } catch (err) {
        if (outcomeUnknown(err instanceof ContractServiceError ? err.code : undefined)) setUnverified(true);
        Alert.alert('Error', err instanceof ContractServiceError ? err.message : 'Ocurrió un error. Inténtalo de nuevo.');
        await load();
      } finally {
        setIsProcessing(false);
      }
    });

  const confirmThen = (title: string, message: string, action: () => Promise<void>, ok = 'Confirmar', onSuccess?: () => unknown) =>
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel' },
      { text: ok, onPress: () => run(action, onSuccess) },
    ]);

  const submitDispute = () => {
    const problem = disputeReasonProblem(reason);
    if (problem) return Alert.alert('Motivo incompleto', problem);
    setDisputeOpen(false);
    run(async () => {
      await openDispute(contractId, reason);
      setReason('');
    });
  };

  if (!contract && !error) {
    return (
      <View className="flex-1 bg-white items-center justify-center">
        <ActivityIndicator size="large" color="#00B4D8" />
        <Text className="text-gray-600 mt-4">Cargando seguimiento...</Text>
      </View>
    );
  }

  if (!contract) {
    return (
      <View className="flex-1 bg-white items-center justify-center px-6">
        <Text className="text-xl font-bold text-gray-900 mb-2">Error</Text>
        <Text className="text-gray-600 text-center mb-6">{error}</Text>
        <Button variant="primary" onPress={load}>
          Reintentar
        </Button>
        <Pressable onPress={() => router.back()} className="py-3">
          <Text className="text-primary font-semibold">Volver</Text>
        </Pressable>
      </View>
    );
  }

  const can = unverified
    ? { pay: false, leave: false, ship: false, receive: false, release: false, dispute: false }
    : contractActions(contract.my_role, contract.status);
  const steps = timelineStates(contract.status);
  const status = statusInfo(contract.status);
  const otherParty = contract.my_role === 'buyer' ? contract.seller_name : contract.buyer_name;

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
          <Text className="text-xl font-bold text-gray-900">Estado de Kiwi</Text>
        </View>
      </View>

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        {/* Contract Info */}
        <View className="px-6 py-4 border-b border-gray-100">
          <Text className="text-sm text-gray-500 mb-1">
            {contract.my_role === 'buyer' ? 'Compra' : 'Venta'}
            {otherParty ? ` · ${contract.my_role === 'buyer' ? 'Vendedor' : 'Comprador'}: ${otherParty}` : ''}
          </Text>
          <Text className="text-lg font-semibold text-gray-900 mb-2">{contract.title}</Text>
          <View className="flex-row items-center gap-2">
            <View className={`px-3 py-1 rounded-full ${status.color}`}>
              <Text className="text-sm font-semibold text-white">{status.text}</Text>
            </View>
            <Text className="text-sm text-gray-600">{formatBOB(contract.price_cents)}</Text>
          </View>
        </View>

        {/* Timeline, or a banner for terminal branches that have no linear path */}
        <View className="px-6 py-6">
          {steps ? (
            TIMELINE_STEPS.map((step, index) => (
              <TimelineStepItem
                key={step.id}
                step={step}
                index={index}
                state={steps[index]}
                isLast={index === TIMELINE_STEPS.length - 1}
              />
            ))
          ) : contract.status === 'disputed' ? (
            <View className="bg-red-50 rounded-xl p-4">
              <Text className="text-base font-semibold text-red-900 mb-1">Contrato en disputa</Text>
              <Text className="text-sm text-red-800 leading-5">
                Se abrió una disputa. Los fondos permanecen en custodia hasta que se resuelva el caso.
              </Text>
            </View>
          ) : (
            <View className="bg-orange-50 rounded-xl p-4">
              <Text className="text-base font-semibold text-orange-900 mb-1">Contrato reembolsado</Text>
              <Text className="text-sm text-orange-800 leading-5">
                La disputa se resolvió y los fondos fueron devueltos al comprador.
              </Text>
            </View>
          )}
        </View>

        {/* Actions */}
        <View className="px-6 pb-8 gap-3">
          {unverified && (
            <>
              <Text className="text-sm text-gray-600 text-center">
                No pudimos confirmar si la acción se aplicó. Actualiza el estado antes de continuar.
              </Text>
              <Button variant="primary" size="lg" onPress={() => run(async () => {})} disabled={isProcessing} className="w-full bg-[#1A3044]">
                Actualizar estado
              </Button>
            </>
          )}
          {can.pay && (
            <Button
              variant="primary"
              size="lg"
              onPress={() => router.push(`/payment?contractId=${contract.id}`)}
              disabled={isProcessing}
              className="w-full bg-[#1A3044]"
            >
              Realizar pago simulado
            </Button>
          )}

          {can.leave && (
            <Button
              variant="outline"
              size="lg"
              onPress={() =>
                confirmThen(
                  'Salir del contrato',
                  'Dejarás de ver este contrato y el vendedor podrá ofrecerlo a otra persona. Para volver necesitarás un código nuevo.',
                  () => leaveContract(contract.id),
                  'Salir',
                  () => router.dismissTo('/home')
                )
              }
              disabled={isProcessing}
              className="w-full"
            >
              Salir del contrato
            </Button>
          )}

          {can.ship && (
            <Button
              variant="primary"
              size="lg"
              onPress={() =>
                confirmThen('Confirmar envío', '¿Confirmas que enviaste el producto al comprador?', () => confirmShipment(contract.id))
              }
              disabled={isProcessing}
              className="w-full bg-[#1A3044]"
            >
              {isProcessing ? <ActivityIndicator size="small" color="#FFFFFF" /> : 'Confirmar envío'}
            </Button>
          )}

          {can.receive && (
            <Button
              variant="primary"
              size="lg"
              onPress={() =>
                confirmThen(
                  'Confirmar recepción',
                  'Confirmas que recibiste el producto. Esto NO libera el pago: después podrás liberar los fondos en un segundo paso.',
                  () => confirmReceipt(contract.id)
                )
              }
              disabled={isProcessing}
              className="w-full bg-[#1A3044]"
            >
              {isProcessing ? <ActivityIndicator size="small" color="#FFFFFF" /> : 'Confirmar recepción'}
            </Button>
          )}

          {can.release && (
            <Button
              variant="primary"
              size="lg"
              onPress={() =>
                confirmThen(
                  'Liberar fondos',
                  'Se liberará el pago al vendedor y el contrato se completará. No se puede deshacer. Es una liberación simulada (demo): no se mueve dinero real.',
                  () => releaseFunds(contract.id),
                  'Liberar'
                )
              }
              disabled={isProcessing}
              className="w-full bg-green-600"
            >
              {isProcessing ? <ActivityIndicator size="small" color="#FFFFFF" /> : 'Liberar fondos'}
            </Button>
          )}

          {can.dispute && (
            <Pressable
              accessibilityRole="button"
              onPress={() => setDisputeOpen(true)}
              disabled={isProcessing}
              className="w-full py-4 rounded-xl bg-red-500 active:opacity-80"
            >
              <Text className="text-white text-center font-semibold text-base">Reportar un problema</Text>
            </Pressable>
          )}
        </View>

        {/* Info Note */}
        <View className="px-6 pb-8">
          <View className="bg-blue-50 rounded-xl p-4">
            <Text className="text-sm text-blue-900 leading-5">
              💡 <Text className="font-semibold">Nota:</Text> El pago es simulado (demo). Los fondos quedan en custodia de Kiwi
              hasta que el comprador confirme la recepción y, en un segundo paso, los libere. Si hay algún problema, puedes
              reportarlo mientras el contrato esté en custodia, enviado o recibido.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Alert.prompt is iOS-only: a Modal works on both platforms. */}
      <Modal visible={disputeOpen} transparent animationType="fade" onRequestClose={() => setDisputeOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1 bg-black/50 items-center justify-center px-6"
        >
          <View className="bg-white rounded-2xl p-5 w-full">
            <Text className="text-lg font-bold text-gray-900 mb-1">Reportar un problema</Text>
            <Text className="text-sm text-gray-600 mb-3">Describe qué ocurrió (entre 10 y 1000 caracteres).</Text>
            <Input
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={1000}
              numberOfLines={4}
              textAlignVertical="top"
              placeholder="Motivo de la disputa"
              accessibilityLabel="Motivo de la disputa"
              className="h-28"
            />
            <Text className="text-xs text-gray-400 text-right mt-1 mb-4">{reason.length}/1000</Text>
            <View className="flex-row gap-3">
              <Pressable
                accessibilityRole="button"
                onPress={() => setDisputeOpen(false)}
                className="flex-1 py-3 rounded-xl bg-gray-100 active:opacity-80"
              >
                <Text className="text-center font-semibold text-gray-700">Cancelar</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={submitDispute}
                className="flex-1 py-3 rounded-xl bg-red-500 active:opacity-80"
              >
                <Text className="text-center font-semibold text-white">Enviar disputa</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
