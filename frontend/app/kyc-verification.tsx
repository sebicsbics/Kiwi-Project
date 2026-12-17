import { View, ScrollView, Alert, Image } from 'react-native';
import { useState, useEffect, useCallback, useRef } from 'react';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BadgeCheck, Camera, CircleHelp, Clock, CloudOff, RefreshCw, TriangleAlert } from 'lucide-react-native';
import {
  ActionBar, Button, DocumentTypeSelector, HelpModal, IconButton, ImageUpload, Note, ProgressBar, ScreenHeader, StateView, Text,
  type DocumentType,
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

function StepTitle({ title, text }: { title: string; text: string }) {
  return (
    <View>
      <Text accessibilityRole="header" className="font-display text-2xl text-ink">{title}</Text>
      <Text className="mt-2 text-base leading-6 text-muted">{text}</Text>
    </View>
  );
}

export default function KYCVerification() {
  const { user, refreshUser } = useAuth();
  const uid = user?.id;
  const { bottom } = useSafeAreaInsets();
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

  const getDocumentLabel = () => {
    switch (documentType) {
      case 'id-card':
        return 'Carnet de identidad';
      case 'passport':
        return 'Pasaporte';
      case 'driver-license':
        return 'Licencia de conducir';
      default:
        return 'Documento';
    }
  };

  const form = canSubmit && currentStep !== 'complete';

  return (
    <View className="flex-1 bg-surface">
      <ScreenHeader
        title="Verifica tu identidad"
        right={<IconButton icon={CircleHelp} label="Ayuda" onPress={() => setShowHelp(true)} />}
      />
      {form && <View className="px-5 pb-2"><ProgressBar progress={getProgress()} /></View>}

      <HelpModal
        visible={showHelp}
        onClose={() => setShowHelp(false)}
        title="Para que salga bien"
        tips={[
          'El documento debe verse completo y sin reflejos.',
          'Busca un lugar bien iluminado.',
          'Comprueba que todos los datos se puedan leer.',
          'En la selfie, mira directamente a la cámara.',
          'No uses filtros ni edites las imágenes.',
        ]}
      />

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false} contentContainerClassName="gap-6 px-5 pt-4" contentContainerStyle={{ paddingBottom: bottom + 24 }}>
        {currentStep === 'complete' ? (
          <StateView
            icon={BadgeCheck}
            title="Verificación enviada"
            message="Tus documentos están en revisión."
            actionLabel="Finalizar"
            onAction={() => router.back()}
          />
        ) : status === null ? (
          check === 'error' ? (
            <StateView
              icon={CloudOff}
              title="No pudimos consultar tu verificación"
              message="Revisa tu conexión e inténtalo de nuevo."
              actionLabel="Reintentar"
              onAction={checkStatus}
            />
          ) : (
            <StateView title="Consultando tu verificación" />
          )
        ) : status === 'verified' ? (
          <StateView icon={BadgeCheck} title="Tu identidad está verificada" />
        ) : status === 'pending' ? (
          <StateView icon={Clock} title="Estamos revisando tus documentos" message="No necesitas enviar nada más por ahora." />
        ) : null}

        {form && currentStep === 'document-type' && (
          <>
            {status === 'rejected' && (
              <Note tone="danger" icon={TriangleAlert} title="Tu verificación anterior fue rechazada">
                {latest?.rejection_reason
                  ? `${latest.rejection_reason.replace(/\.\s*$/, '')}. Puedes enviar tus documentos de nuevo.`
                  : 'Puedes enviar tus documentos de nuevo.'}
              </Note>
            )}
            <StepTitle title="¿Qué documento usarás?" text="Solo lo usaremos para comprobar quién eres. Nadie más puede verlo en la app." />
            <DocumentTypeSelector selectedType={documentType} onSelect={setDocumentType} />
          </>
        )}

        {form && currentStep === 'document-upload' && (
          <>
            <StepTitle title={getDocumentLabel()} text="Sube una foto clara de cada lado." />
            <ImageUpload
              label="Anverso"
              onImageSelected={(uri, asset) => setFront(uri ? { uri, ...asset } : null)}
              imageUri={front?.uri}
              validationMessage={frontValidation.message}
              validationStatus={frontValidation.status}
            />
            <ImageUpload
              label="Reverso"
              onImageSelected={(uri, asset) => setBack(uri ? { uri, ...asset } : null)}
              imageUri={back?.uri}
              validationMessage={backValidation.message}
              validationStatus={backValidation.status}
            />
          </>
        )}

        {form && currentStep === 'selfie' && (
          <>
            <StepTitle title="Ahora, una selfie" text="Mira a la cámara en un lugar bien iluminado." />
            {selfie && (
              <Image
                source={{ uri: selfie.uri }}
                style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: 32 }}
                resizeMode="cover"
                accessibilityLabel="Tu selfie"
              />
            )}
          </>
        )}
      </ScrollView>

      {form && (
        <ActionBar>
          {currentStep === 'document-type' && (
            <Button size="lg" onPress={handleContinueToUpload} disabled={!documentType}>Continuar</Button>
          )}
          {currentStep === 'document-upload' && (
            <Button size="lg" onPress={handleContinueToSelfie} disabled={!front || !back}>Continuar</Button>
          )}
          {currentStep === 'selfie' && (selfie ? (
            <>
              <Button size="lg" onPress={handleCompleteSelfie} loading={isUploading}>Enviar verificación</Button>
              <Button variant="outline" icon={RefreshCw} onPress={() => setSelfie(null)} disabled={isUploading}>Tomar otra</Button>
            </>
          ) : (
            <Button size="lg" icon={Camera} onPress={handleTakeSelfie}>Tomar selfie</Button>
          ))}
        </ActionBar>
      )}
    </View>
  );
}
