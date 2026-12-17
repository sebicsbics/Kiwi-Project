import { View, Text, ScrollView, Alert, Image, ActivityIndicator } from 'react-native';
import { useState, useEffect, useCallback, useRef } from 'react';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { 
  Button, 
  Card, 
  ProgressBar, 
  ImageUpload, 
  DocumentTypeSelector,
  HelpModal,
  type DocumentType 
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useSingleFlight } from '@/lib/singleFlight';
import { latestSubmission, submitKyc, KycServiceError, type KycSubmission } from '@/services/kyc';
import { photoProblem } from '@/utils/photos';
import { effectiveKycStatus } from '@/utils/kycStatus';

type VerificationStep = 'document-type' | 'document-upload' | 'selfie' | 'complete';

interface ValidationState {
  message: string;
  status: 'success' | 'error' | 'warning' | null;
}

type Picked = { uri: string; mimeType?: string | null; fileSize?: number | null };

const SERVICE_TYPE = { 'id-card': 'CI', passport: 'Passport', 'driver-license': 'License' } as const;

// Format and size checks are the real ones (same as listing photos); nothing about the document itself is verified here.
function validate(img: Picked): ValidationState {
  const problem = photoProblem(img, 1);
  return problem
    ? { message: problem.replace(/^Foto 1: /, '').replace(/^./, c => c.toUpperCase()), status: 'error' }
    : { message: 'Imagen lista para enviar', status: 'success' };
}

export default function KYCVerification() {
  const { user, refreshUser } = useAuth();
  const uid = user?.id;
  const [currentStep, setCurrentStep] = useState<VerificationStep>('document-type');
  const [documentType, setDocumentType] = useState<DocumentType | null>(null);
  const [front, setFront] = useState<Picked | null>(null);
  const [back, setBack] = useState<Picked | null>(null);
  const [selfie, setSelfie] = useState<Picked | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const flight = useSingleFlight();

  // The server does not prevent duplicate submissions, so the form is only offered when BOTH the profile
  // status and the latest submission are known (a verified profile must never see the form).
  const [latest, setLatest] = useState<KycSubmission | null>(null);
  const [check, setCheck] = useState<'loading' | 'ok' | 'error'>('loading');
  const refreshRef = useRef(refreshUser); // keeps checkStatus stable: refreshUser changes whenever user does
  refreshRef.current = refreshUser;
  const checkStatus = useCallback(async () => {
    if (!uid) return;
    setCheck('loading');
    try {
      const [submission] = await Promise.all([latestSubmission(uid), refreshRef.current()]);
      setLatest(submission);
      setCheck('ok');
    } catch {
      setCheck('error');
    }
  }, [uid]);
  useEffect(() => {
    checkStatus();
  }, [checkStatus]);
  const status = user && check === 'ok' ? effectiveKycStatus(user.kyc_status, latest?.status ?? null) : null;
  const canSubmit = status === 'not_submitted' || status === 'rejected';

  const frontValidation = front ? validate(front) : { message: '', status: null };
  const backValidation = back ? validate(back) : { message: '', status: null };

  // Calculate progress based on current step
  const getProgress = () => {
    switch (currentStep) {
      case 'document-type':
        return documentType ? 25 : 0;
      case 'document-upload':
        if (front && back) return 75;
        if (front || back) return 50;
        return 25;
      case 'selfie':
        return selfie ? 100 : 75;
      case 'complete':
        return 100;
      default:
        return 0;
    }
  };

  const handleDocumentTypeSelect = (type: DocumentType) => {
    setDocumentType(type);
  };

  const handleContinueToUpload = () => {
    if (!documentType) {
      Alert.alert('Error', 'Por favor selecciona un tipo de documento');
      return;
    }
    setCurrentStep('document-upload');
  };

  const handleContinueToSelfie = () => {
    if (!front || !back) {
      Alert.alert('Error', 'Por favor sube ambas imágenes del documento');
      return;
    }
    if (validate(front).status === 'error' || validate(back).status === 'error') {
      Alert.alert('Imagen no válida', 'Revisa el formato (JPG, PNG o WebP) y el tamaño (máximo 5 MB) de las imágenes.');
      return;
    }
    setCurrentStep('selfie');
  };

  const handleTakeSelfie = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    
    if (status !== 'granted') {
      Alert.alert('Permisos necesarios', 'Se necesitan permisos de cámara para tomar la selfie');
      return;
    }

    try {
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.8,
        cameraType: ImagePicker.CameraType.front,
      });

      if (!result.canceled && result.assets[0]) {
        const { uri, mimeType, fileSize } = result.assets[0];
        setSelfie({ uri, mimeType, fileSize });
      }
    } catch {
      Alert.alert('Error', 'No se pudo tomar la selfie');
    }
  };

  const handleCompleteSelfie = () =>
    flight(async () => {
      if (!uid || !documentType || !front || !back || !selfie) return;
      setIsUploading(true);
      try {
        await submitKyc(uid, { documentType: SERVICE_TYPE[documentType], front, back, selfie });
        setCurrentStep('complete'); // only reached if the insert succeeded
        await checkStatus();
      } catch (err) {
        Alert.alert('No se pudo enviar', err instanceof KycServiceError ? err.message : 'Ocurrió un error. Inténtalo de nuevo.');
        // The insert may have been committed with the response lost: re-check so an existing pending row hides the form.
        await checkStatus();
      } finally {
        setIsUploading(false);
      }
    });

  const handleFinish = () => {
    Alert.alert(
      'Verificación enviada',
      'Tus documentos fueron enviados y están en revisión. Este proceso puede tardar hasta 24 horas.',
      [
        {
          text: 'OK',
          onPress: () => router.back(),
        },
      ]
    );
  };

  const getDocumentLabel = () => {
    switch (documentType) {
      case 'id-card':
        return 'Carnet de Identidad';
      case 'passport':
        return 'Pasaporte';
      case 'driver-license':
        return 'Licencia de Conducir';
      default:
        return 'Documento';
    }
  };

  return (
    <View className="flex-1 bg-gray-50">
      {/* Header */}
      <View className="bg-white pt-12 pb-6 px-6 border-b border-gray-200">
        <View className="flex-row items-center mb-4">
          <Button
            variant="outline"
            size="sm"
            accessibilityLabel="Volver"
            onPress={() => router.back()}
            className="mr-3 w-10 h-10 rounded-full p-0"
          >
            <Ionicons name="arrow-back" size={20} color="#6FA830" />
          </Button>
          <Text className="text-2xl font-bold text-gray-900 flex-1">
            Verificación de Identidad
          </Text>
          <Button
            variant="outline"
            size="sm"
            accessibilityLabel="Ayuda"
            onPress={() => setShowHelp(true)}
            className="w-10 h-10 rounded-full p-0"
          >
            <Ionicons name="help-circle-outline" size={20} color="#6FA830" />
          </Button>
        </View>
        <ProgressBar progress={getProgress()} />
      </View>

      {/* Help Modal */}
      <HelpModal
        visible={showHelp}
        onClose={() => setShowHelp(false)}
        title="Consejos para una buena verificación"
        tips={[
          'Asegúrate de que tu documento esté completamente visible y sin reflejos',
          'Toma las fotos en un lugar bien iluminado',
          'Verifica que toda la información del documento sea legible',
          'Para la selfie, mira directamente a la cámara',
          'No uses filtros ni edites las imágenes',
          'El proceso puede tardar hasta 24 horas en ser revisado'
        ]}
      />

      <ScrollView className="flex-1 px-6 py-6">
        {currentStep !== 'complete' && status === null && (
          <View className="items-center py-8">
            {check === 'loading' ? (
              <ActivityIndicator size="large" color="#00B4D8" />
            ) : (
              <>
                <Text className="text-gray-600 text-center mb-4">No se pudo consultar el estado de tu verificación.</Text>
                <Button onPress={checkStatus}>Reintentar</Button>
              </>
            )}
          </View>
        )}

        {currentStep !== 'complete' && (status === 'pending' || status === 'verified') && (
          <Card>
            <Text className="text-white text-base leading-6">
              {status === 'verified'
                ? 'Tu identidad ya está verificada.'
                : 'Tu verificación está en revisión. Te avisaremos cuando termine; puede tardar hasta 24 horas.'}
            </Text>
          </Card>
        )}

        {currentStep !== 'complete' && status === 'rejected' && currentStep === 'document-type' && (
          <Card className="mb-6">
            <Text className="text-white text-base leading-6">
              Tu verificación anterior fue rechazada
              {latest?.rejection_reason ? `: ${latest.rejection_reason}` : '.'} Puedes enviar tus documentos de nuevo.
            </Text>
          </Card>
        )}

        {/* Document Type Selection */}
        {canSubmit && currentStep === 'document-type' && (
          <View>
            <Card className="mb-7">
              <Text className="text-white text-base leading-6">
                Para completar tu verificación, necesitamos validar tu identidad. 
                Selecciona el tipo de documento que deseas usar.
              </Text>
            </Card>

            <DocumentTypeSelector
              selectedType={documentType}
              onSelect={handleDocumentTypeSelect}
            />

            <Button
              size="lg"
              onPress={handleContinueToUpload}
              disabled={!documentType}
              className={`w-full ${!documentType ? 'opacity-50' : ''}`}
            >
              Continuar
            </Button>
          </View>
        )}

        {/* Document Upload */}
        {canSubmit && currentStep === 'document-upload' && (
          <View>
            <Card className="mb-6">
              <View className="flex-row items-start">
                <View className="w-10 h-10 rounded-full bg-primary items-center justify-center mr-3">
                  <Ionicons name="information" size={20} color="white" />
                </View>
                <View className="flex-1">
                  <Text className="text-base font-semibold text-white mb-1">
                    Sube las imágenes de tu {getDocumentLabel()}
                  </Text>
                  <Text className="text-white text-sm">
                    Asegúrate de que las imágenes sean claras y que toda la información sea legible.
                  </Text>
                </View>
              </View>
            </Card>

            <ImageUpload
              label={`Anverso del ${getDocumentLabel()}`}
              onImageSelected={(uri, asset) => setFront(uri ? { uri, ...asset } : null)}
              imageUri={front?.uri}
              validationMessage={frontValidation.message}
              validationStatus={frontValidation.status}
            />

            <ImageUpload
              label={`Reverso del ${getDocumentLabel()}`}
              onImageSelected={(uri, asset) => setBack(uri ? { uri, ...asset } : null)}
              imageUri={back?.uri}
              validationMessage={backValidation.message}
              validationStatus={backValidation.status}
            />

            <Button
              size="lg"
              onPress={handleContinueToSelfie}
              disabled={!front || !back}
              className={`w-full ${!front || !back ? 'opacity-50' : ''}`}
            >
              Continuar
            </Button>
          </View>
        )}

        {/* Selfie Capture */}
        {canSubmit && currentStep === 'selfie' && (
          <View>
            <Card className="mb-6">
              <View className="flex-row items-start">
                <View className="w-10 h-10 rounded-full bg-primary items-center justify-center mr-3">
                  <Ionicons name="camera" size={20} color="white" />
                </View>
                <View className="flex-1">
                  <Text className="text-base font-semibold text-white mb-1">
                    Toma una selfie
                  </Text>
                  <Text className="text-white text-sm">
                    Para validar tu identidad, necesitamos una foto tuya. 
                    Asegúrate de estar en un lugar bien iluminado.
                  </Text>
                </View>
              </View>
            </Card>

            {!selfie ? (
              <Button
                size="lg"
                onPress={handleTakeSelfie}
                className="w-full mb-4"
              >
                <View className="flex-row items-center">
                  <Ionicons name="camera-outline" size={24} color="white" />
                  <Text className="text-white font-semibold text-lg ml-2">
                    Tomar Selfie
                  </Text>
                </View>
              </Button>
            ) : (
              <View className="mb-6">
                <Text className="text-sm font-medium text-gray-700 mb-2">
                  Tu selfie
                </Text>
                <View className="relative">
                  <Image
                    source={{ uri: selfie.uri }}
                    className="w-full aspect-[3/4] rounded-xl"
                    resizeMode="cover"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    accessibilityLabel="Tomar otra selfie"
                    onPress={() => setSelfie(null)}
                    className="absolute top-2 right-2 bg-white"
                  >
                    <Ionicons name="refresh" size={20} color="#6FA830" />
                  </Button>
                </View>
                <View className="flex-row items-center mt-3 bg-green-50 p-3 rounded-lg">
                  <Ionicons name="checkmark-circle" size={20} color="#16A34A" />
                  <Text className="text-green-700 text-sm ml-2">
                    Selfie capturada
                  </Text>
                </View>
              </View>
            )}

            {selfie && (
              <Button
                size="lg"
                onPress={handleCompleteSelfie}
                disabled={isUploading}
                className={`w-full ${isUploading ? 'opacity-50' : ''}`}
              >
                {isUploading ? 'Enviando...' : 'Enviar verificación'}
              </Button>
            )}
          </View>
        )}

        {/* Completion */}
        {currentStep === 'complete' && (
          <View className="items-center py-8">
            <View className="w-24 h-24 rounded-full bg-primary items-center justify-center mb-6">
              <Ionicons name="checkmark" size={48} color="white" />
            </View>
            
            <Text className="text-2xl font-bold text-gray-900 mb-3 text-center">
              ¡Verificación enviada!
            </Text>
            
            <Text className="text-gray-600 text-center mb-8 px-4">
              Tus documentos fueron enviados y están en revisión. 
              Te avisaremos cuando termine.
            </Text>

            <Card className="w-full mb-6">
              <View className="space-y-3">
                <View className="flex-row items-center py-2">
                  <Ionicons name="checkmark-circle" size={24} color="#16A34A" />
                  <Text className="text-gray-700 ml-3">Tipo de documento seleccionado</Text>
                </View>
                <View className="flex-row items-center py-2">
                  <Ionicons name="checkmark-circle" size={24} color="#16A34A" />
                  <Text className="text-gray-700 ml-3">Documentos subidos</Text>
                </View>
                <View className="flex-row items-center py-2">
                  <Ionicons name="checkmark-circle" size={24} color="#16A34A" />
                  <Text className="text-gray-700 ml-3">Selfie capturada</Text>
                </View>
              </View>
            </Card>

            <Button
              size="lg"
              onPress={handleFinish}
              className="w-full"
            >
              Finalizar
            </Button>
          </View>
        )}
      </ScrollView>
    </View>
  );
}