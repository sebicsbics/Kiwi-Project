import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, QrCode, type LucideIcon } from 'lucide-react-native';
import { router, useNavigation } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { ActionBar, Button, Input, Note, ScreenHeader, StateView, Text } from '@/components/ui';
import { joinContract, ContractServiceError } from '@/services/contracts';
import { parseAccessCode } from '@/utils/accessCode';
import colors from '@/theme/colors.json';

function ModeTab({ icon: Icon, label, selected, onPress }: { icon: LucideIcon; label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`min-h-11 flex-1 flex-row items-center justify-center gap-2 rounded-xl ${selected ? 'bg-ink' : 'active:bg-surface'}`}
    >
      <Icon size={18} color={selected ? colors.primary.light : colors.muted} strokeWidth={2.25} />
      <Text className={`font-semibold text-sm ${selected ? 'text-white' : 'text-muted'}`}>{label}</Text>
    </Pressable>
  );
}

export default function ScanOrEnterCodeScreen() {
  const [scanMode, setScanMode] = useState<'qr' | 'manual'>('manual');
  const [manualCode, setManualCode] = useState('');
  const [permission, requestPermission] = useCameraPermissions();
  const [isSearching, setIsSearching] = useState(false);
  // The camera fires onBarcodeScanned continuously: this ref lets exactly one join flow run at a time.
  const busy = useRef(false);
  // The camera keeps seeing the same QR after cancel/error: ignore a repeat of the last handled scan (each bad code costs a lockout attempt).
  const lastScan = useRef<string | null>(null);
  const navigation = useNavigation();

  useEffect(() => {
    lastScan.current = null; // switching mode lets the user retry the same QR on purpose
  }, [scanMode]);

  const release = () => {
    busy.current = false;
    setIsSearching(false);
  };

  const showError = (title: string, message: string) =>
    Alert.alert(title, message, [{ text: 'OK', onPress: release }], { cancelable: true, onDismiss: release });

  // No lookup before joining (the server forbids it), so ask for consent first.
  const confirmAndJoin = (raw: string) => {
    if (busy.current) return;
    busy.current = true;
    const code = parseAccessCode(raw);
    if (!code) {
      showError('Código no válido', 'El código tiene 10 caracteres entre letras y números. Revísalo e inténtalo de nuevo.');
      return;
    }
    Alert.alert(
      'Unirte como comprador',
      'Al continuar quedarás registrado como el comprador de este producto. Podrás salir del contrato mientras no hayas pagado. ¿Deseas continuar?',
      [
        { text: 'Cancelar', style: 'cancel', onPress: release },
        {
          text: 'Unirme',
          onPress: async () => {
            setIsSearching(true);
            try {
              const id = await joinContract(code);
              if (navigation.isFocused()) router.replace(`/product/${id}`);
            } catch (error) {
              if (error instanceof ContractServiceError && error.code === 'network') {
                // The join may have been committed with the response lost; a retry would then say invalid_code.
                showError('Sin conexión', 'No pudimos confirmar la respuesta. Si te uniste, verás el producto en Inicio.');
              } else {
                showError('Error', error instanceof ContractServiceError ? error.message : 'Ocurrió un error. Inténtalo de nuevo.');
              }
            }
          },
        },
      ],
      { cancelable: true, onDismiss: release }
    );
  };

  const handleScanModeToggle = async () => {
    if (scanMode === 'manual') {
      // Switching to QR mode - request camera permission
      if (!permission?.granted) {
        const result = await requestPermission();
        if (!result.granted) {
          Alert.alert(
            'Permiso de cámara requerido',
            'Necesitamos acceso a la cámara para escanear códigos QR'
          );
          return;
        }
      }
      setScanMode('qr');
    } else {
      setScanMode('manual');
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 bg-surface">
      <ScreenHeader title="Comprar con código" />
      <View accessibilityRole="tablist" className="mx-5 mb-5 flex-row gap-1 rounded-2xl border border-line bg-white p-1">
        <ModeTab icon={Keyboard} label="Código" selected={scanMode === 'manual'} onPress={() => setScanMode('manual')} />
        <ModeTab icon={QrCode} label="Escanear QR" selected={scanMode === 'qr'} onPress={() => scanMode === 'manual' && handleScanModeToggle()} />
      </View>

      {scanMode === 'qr' ? (
        <View className="mx-5 mb-8 flex-1 overflow-hidden rounded-[32px] bg-ink">
          {permission?.granted ? (
            <>
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                onBarcodeScanned={({ data }) => {
                  if (busy.current || data === lastScan.current) return;
                  lastScan.current = data;
                  confirmAndJoin(data);
                }}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              />
              <View pointerEvents="none" className="absolute inset-0 items-center justify-center gap-6 px-6">
                <View className="h-60 w-60 rounded-[32px] border-4 border-primary" />
                <View className="rounded-full bg-ink/80 px-4 py-2">
                  <Text className="text-center font-medium text-sm text-white">Encuadra el QR que te mostró el vendedor</Text>
                </View>
              </View>
              {isSearching && (
                <View className="absolute inset-0 items-center justify-center bg-ink/60">
                  <ActivityIndicator size="large" color={colors.primary.DEFAULT} />
                </View>
              )}
            </>
          ) : (
            <View className="flex-1 justify-center bg-white">
              <StateView icon={Camera} title="Necesitamos la cámara" message="Actívala para escanear el QR, o ingresa el código a mano." />
            </View>
          )}
        </View>
      ) : (
        <>
          <ScrollView className="flex-1" keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 px-5 pb-6">
            <Input
              label="Código del vendedor"
              placeholder="AX99KL23MN"
              value={manualCode}
              onChangeText={setManualCode}
              className="font-display text-xl tracking-widest"
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!isSearching}
              helper="10 caracteres entre letras y números"
            />
            <Note>Tras 5 intentos fallidos tendrás que esperar 15 minutos para volver a probar.</Note>
          </ScrollView>
          <ActionBar>
            <Button size="lg" onPress={() => confirmAndJoin(manualCode)} loading={isSearching}>Unirme como comprador</Button>
          </ActionBar>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
