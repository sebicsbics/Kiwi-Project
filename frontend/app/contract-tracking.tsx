import { View, ScrollView, Alert, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { useState, useCallback, useRef } from 'react';
import { Check, CloudOff, LogOut, PackageCheck, RefreshCw, TriangleAlert, Truck, Undo2, Wallet } from 'lucide-react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ActionBar, Button, Card, Input, Note, ScreenHeader, SeedMark, StageBar, StateView, StatusBadge, Text,
} from '@/components/ui';
import {
  getContract, subscribeToContracts, confirmShipment, confirmReceipt, leaveContract, openDispute, releaseFunds,
  ContractServiceError, type Contract,
} from '@/services/contracts';
import { useSingleFlight } from '@/lib/singleFlight';
import { contractActions, timelineStates, disputeReasonProblem, type StepState } from '@/utils/contractActions';
import { outcomeUnknown } from '@/utils/contractErrors';
import { formatBOB } from '@/utils/money';
import colors from '@/theme/colors.json';

// `next` is shown while a step is the pending one; later steps only show their title.
const TIMELINE_STEPS = [
  { title: 'Creado', done: 'El vendedor publicó el producto.', next: '' },
  { title: 'Pagado', done: 'El comprador hizo el pago simulado.', next: 'Falta que el comprador pague.' },
  { title: 'Enviado', done: 'El vendedor despachó el producto.', next: 'Falta que el vendedor envíe el producto.' },
  { title: 'Recepción confirmada', done: 'El comprador confirmó que tiene el producto.', next: 'Falta que el comprador confirme que lo recibió.' },
  { title: 'Fondos liberados', done: 'El vendedor cobró y el contrato se completó.', next: 'Falta que el comprador libere los fondos.' },
];

const STATE_LABEL: Record<StepState, string> = { completed: 'Completado', active: 'Siguiente paso', pending: 'Pendiente' };

function TimelineStep({ index, state }: { index: number; state: StepState }) {
  const { title, done: doneText, next } = TIMELINE_STEPS[index];
  const description = state === 'completed' ? doneText : state === 'active' ? next : '';
  const isLast = index === TIMELINE_STEPS.length - 1;
  const done = state === 'completed';
  return (
    <View accessible accessibilityLabel={`${title}. ${STATE_LABEL[state]}. ${description}`} className="flex-row gap-4">
      <View className="items-center">
        <View
          className={`h-8 w-8 items-center justify-center rounded-full ${
            done ? 'bg-primary' : state === 'active' ? 'border-2 border-primary bg-white' : 'border border-line bg-surface'
          }`}
        >
          {done ? (
            <Check size={16} color={colors.ink} strokeWidth={3} />
          ) : (
            <Text className={`font-display text-sm ${state === 'active' ? 'text-ink' : 'text-muted'}`}>{index + 1}</Text>
          )}
        </View>
        {!isLast && <View className={`my-1 w-0.5 flex-1 ${done ? 'bg-primary' : 'bg-line'}`} />}
      </View>
      <View className={`flex-1 ${isLast ? '' : 'pb-6'}`}>
        <Text className={`pt-1 text-base ${state === 'pending' ? 'text-muted' : 'font-semibold text-ink'}`}>{title}</Text>
        {description ? <Text className="mt-0.5 text-sm leading-5 text-muted">{description}</Text> : null}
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
  const { bottom } = useSafeAreaInsets();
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

  if (!contract) {
    return (
      <View className="flex-1 bg-surface">
        <ScreenHeader title="Seguimiento" />
        {error ? (
          <StateView icon={CloudOff} title="No pudimos abrir el contrato" message={error} actionLabel="Reintentar" onAction={load} />
        ) : (
          <StateView title="Cargando seguimiento" />
        )}
      </View>
    );
  }

  const can = unverified
    ? { pay: false, leave: false, ship: false, receive: false, release: false, dispute: false }
    : contractActions(contract.my_role, contract.status);
  const steps = timelineStates(contract.status);
  const buying = contract.my_role === 'buyer';
  const otherParty = buying ? contract.seller_name : contract.buyer_name;

  return (
    <View className="flex-1 bg-surface">
      <ScreenHeader title="Seguimiento" />
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false} contentContainerClassName="gap-4 px-5 pt-2" contentContainerStyle={{ paddingBottom: bottom + 24 }}>
        <View className="overflow-hidden rounded-[32px] bg-ink p-6">
          <View pointerEvents="none" className="absolute -right-16 -top-16"><SeedMark size={200} opacity={0.18} /></View>
          <StatusBadge status={contract.status} />
          <Text className="mt-4 font-display text-4xl text-white" numberOfLines={1} adjustsFontSizeToFit>{formatBOB(contract.price_cents)}</Text>
          <Text className="mt-2 font-semibold text-base text-white">{contract.title}</Text>
          <Text className="mb-5 mt-0.5 text-sm text-white/80">
            {otherParty ? `${buying ? 'Vende' : 'Compra'} ${otherParty}` : 'Aún sin comprador'}
          </Text>
          <StageBar onDark status={contract.status} />
        </View>

        {steps ? (
          <Card>
            {steps.map((state, index) => <TimelineStep key={index} index={index} state={state} />)}
          </Card>
        ) : contract.status === 'disputed' ? (
          <Note tone="danger" icon={TriangleAlert} title="Contrato en disputa">
            Los fondos permanecen en custodia hasta que se resuelva el caso.
          </Note>
        ) : (
          <Note tone="warning" icon={Undo2} title="Contrato reembolsado">
            La disputa se resolvió y los fondos fueron devueltos al comprador.
          </Note>
        )}

        <Note>
          El pago es simulado. Los fondos quedan en custodia hasta que el comprador confirme la recepción y, en un segundo paso, los libere.
        </Note>

        {can.leave && (
          <Button
            variant="outline"
            icon={LogOut}
            disabled={isProcessing}
            onPress={() =>
              confirmThen(
                'Salir del contrato',
                'Dejarás de ver este contrato y el vendedor podrá ofrecerlo a otra persona. Para volver necesitarás un código nuevo.',
                () => leaveContract(contract.id),
                'Salir',
                () => router.dismissTo('/home')
              )
            }
          >
            Salir del contrato
          </Button>
        )}
        {can.dispute && (
          <Button variant="danger" icon={TriangleAlert} disabled={isProcessing} onPress={() => setDisputeOpen(true)}>
            Reportar un problema
          </Button>
        )}
      </ScrollView>

      {(unverified || can.pay || can.ship || can.receive || can.release) && (
        <ActionBar>
          {unverified && (
            <>
              <Text className="text-center text-sm text-muted">
                No pudimos confirmar si la acción se aplicó. Actualiza el estado antes de continuar.
              </Text>
              <Button size="lg" icon={RefreshCw} loading={isProcessing} onPress={() => run(async () => {})}>Actualizar estado</Button>
            </>
          )}
          {can.pay && (
            <Button size="lg" disabled={isProcessing} onPress={() => router.push(`/payment?contractId=${contract.id}`)}>
              Realizar pago simulado
            </Button>
          )}
          {can.ship && (
            <Button
              size="lg"
              icon={Truck}
              loading={isProcessing}
              onPress={() =>
                confirmThen('Confirmar envío', '¿Confirmas que enviaste el producto al comprador?', () => confirmShipment(contract.id))
              }
            >
              Confirmar envío
            </Button>
          )}
          {can.receive && (
            <Button
              size="lg"
              icon={PackageCheck}
              loading={isProcessing}
              onPress={() =>
                confirmThen(
                  'Confirmar recepción',
                  'Confirmas que recibiste el producto. Esto NO libera el pago: después podrás liberar los fondos en un segundo paso.',
                  () => confirmReceipt(contract.id)
                )
              }
            >
              Confirmar recepción
            </Button>
          )}
          {can.release && (
            <Button
              size="lg"
              icon={Wallet}
              loading={isProcessing}
              onPress={() =>
                confirmThen(
                  'Liberar fondos',
                  'Se liberará el pago al vendedor y el contrato se completará. No se puede deshacer. Es una liberación simulada (demo): no se mueve dinero real.',
                  () => releaseFunds(contract.id),
                  'Liberar'
                )
              }
            >
              Liberar fondos
            </Button>
          )}
        </ActionBar>
      )}

      {/* Alert.prompt is iOS-only: a Modal works on both platforms. */}
      <Modal visible={disputeOpen} transparent animationType="fade" onRequestClose={() => setDisputeOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1 items-center justify-center bg-ink/60 px-5"
        >
          <ScrollView className="max-h-full w-full max-w-lg grow-0 rounded-[32px] bg-white" contentContainerClassName="p-6" keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" className="mb-4 font-display text-xl text-ink">Reportar un problema</Text>
            <Input
              label="¿Qué ocurrió?"
              helper={`${reason.length}/1000, mínimo 10 caracteres`}
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={1000}
              textAlignVertical="top"
              placeholder="Describe el problema con el producto o la entrega"
              className="h-32"
            />
            <View className="mt-6 gap-3">
              <Button variant="danger" onPress={submitDispute}>Abrir disputa</Button>
              <Button variant="outline" onPress={() => setDisputeOpen(false)}>Cancelar</Button>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
