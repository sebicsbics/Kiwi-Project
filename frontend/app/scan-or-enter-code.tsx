import { View, Text, Pressable, Alert, ActivityIndicator } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, QrCode, Search } from 'lucide-react-native';
import { router, useNavigation } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Button, Input } from '@/components/ui';
import { joinContract, ContractServiceError } from '@/services/contracts';
import { parseAccessCode } from '@/utils/accessCode';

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
          <Text className="text-xl font-bold text-gray-900">
            Unirme a un producto
          </Text>
        </View>
      </View>

      {/* Main Content */}
      <View className="flex-1 px-4 pt-6">
        {/* Mode Toggle Buttons */}
        <View className="flex-row gap-3 mb-6">
          <Pressable
            onPress={handleScanModeToggle}
            className={`flex-1 py-4 rounded-xl border-2 flex-row items-center justify-center gap-2 ${
              scanMode === 'qr'
                ? 'bg-primary border-primary'
                : 'bg-white border-gray-300'
            }`}
          >
            <QrCode
              size={24}
              color={scanMode === 'qr' ? '#FFFFFF' : '#1A3044'}
              strokeWidth={2}
            />
            <Text
              className={`font-semibold ${
                scanMode === 'qr' ? 'text-white' : 'text-gray-900'
              }`}
            >
              Escanear QR
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setScanMode('manual')}
            className={`flex-1 py-4 rounded-xl border-2 flex-row items-center justify-center gap-2 ${
              scanMode === 'manual'
                ? 'bg-primary border-primary'
                : 'bg-white border-gray-300'
            }`}
          >
            <Search
              size={24}
              color={scanMode === 'manual' ? '#FFFFFF' : '#1A3044'}
              strokeWidth={2}
            />
            <Text
              className={`font-semibold ${
                scanMode === 'manual' ? 'text-white' : 'text-gray-900'
              }`}
            >
              Ingresar código
            </Text>
          </Pressable>
        </View>

        {/* QR Scanner Mode */}
        {scanMode === 'qr' && (
          <View className="flex-1">
            <Text className="text-base text-gray-600 mb-4 text-center">
              Apunta la cámara al código QR del producto
            </Text>
            
            <View className="flex-1 rounded-2xl overflow-hidden bg-black">
              {permission?.granted ? (
                <CameraView
                  style={{ flex: 1 }}
                  facing="back"
                  onBarcodeScanned={({ data }) => {
                    if (busy.current || data === lastScan.current) return;
                    lastScan.current = data;
                    confirmAndJoin(data);
                  }}
                  barcodeScannerSettings={{
                    barcodeTypes: ['qr'],
                  }}
                >
                  {/* Scanner overlay */}
                  <View className="flex-1 items-center justify-center">
                    <View className="w-64 h-64 border-4 border-white rounded-3xl" />
                  </View>
                  {isSearching && (
                    <View className="absolute inset-0 items-center justify-center bg-black/50">
                      <ActivityIndicator size="large" color="#FFFFFF" />
                    </View>
                  )}
                </CameraView>
              ) : (
                <View className="flex-1 items-center justify-center p-6">
                  <QrCode size={64} color="#FFFFFF" strokeWidth={2} />
                  <Text className="text-white text-center mt-4">
                    Permiso de cámara requerido
                  </Text>
                </View>
              )}
            </View>

            <Pressable
              onPress={() => setScanMode('manual')}
              className="mt-4 py-3"
            >
              <Text className="text-primary text-center font-semibold">
                ¿Prefieres ingresar el código manualmente?
              </Text>
            </Pressable>
          </View>
        )}

        {/* Manual Entry Mode */}
        {scanMode === 'manual' && (
          <View className="flex-1">
            <Text className="text-base text-gray-600 mb-4">
              Ingresa el código de acceso que te compartió el vendedor
            </Text>

            <Input
              placeholder="Ej: AX99KL23MN"
              value={manualCode}
              onChangeText={setManualCode}
              className="mb-4"
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!isSearching}
            />

            <Button
              variant="primary"
              size="lg"
              onPress={() => confirmAndJoin(manualCode)}
              className="w-full"
              disabled={isSearching}
            >
              {isSearching ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                'Unirme al producto'
              )}
            </Button>

            <View className="mt-6 p-4 bg-gray-50 rounded-xl">
              <Text className="text-sm text-gray-600">
                💡 El código tiene 10 caracteres entre letras y números, por ejemplo AX99KL23MN. Tras 5 intentos fallidos deberás esperar 15 minutos.
              </Text>
            </View>

            <Pressable
              onPress={handleScanModeToggle}
              className="mt-6 py-3"
            >
              <Text className="text-primary text-center font-semibold">
                ¿Prefieres escanear un código QR?
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}