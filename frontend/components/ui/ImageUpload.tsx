import { ActivityIndicator, Alert, Image, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { CircleCheck, CircleX, ImagePlus, Trash2, TriangleAlert } from 'lucide-react-native';
import { IconButton } from './ScreenHeader';
import { Text } from './Text';
import colors from '@/theme/colors.json';

const VALIDATION = {
  success: { icon: CircleCheck, text: 'text-primary-dark', color: colors.primary.dark },
  error: { icon: CircleX, text: 'text-danger', color: colors.danger.DEFAULT },
  warning: { icon: TriangleAlert, text: 'text-warning', color: colors.warning.DEFAULT },
};

interface ImageUploadProps {
  label: string;
  onImageSelected: (uri: string, asset?: { mimeType?: string | null; fileSize?: number | null }) => void;
  imageUri?: string;
  validationMessage?: string;
  validationStatus?: 'success' | 'error' | 'warning' | null;
}

export function ImageUpload({ 
  label, 
  onImageSelected, 
  imageUri,
  validationMessage,
  validationStatus 
}: ImageUploadProps) {
  const [isLoading, setIsLoading] = useState(false);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (status !== 'granted') {
      Alert.alert('Permiso necesario', 'Permite el acceso a tus fotos para elegir la imagen.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 10],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        const { uri, mimeType, fileSize } = result.assets[0];
        onImageSelected(uri, { mimeType, fileSize });
      }
    } catch {
      // Not logged: in the identity-document flow the error may carry a file URI.
    } finally {
      setIsLoading(false);
    }
  };

  const removeImage = () => {
    onImageSelected('');
  };

  const look = validationStatus ? VALIDATION[validationStatus] : null;

  return (
    <View className="w-full">
      <Text className="mb-2 font-medium text-sm text-ink">{label}</Text>
      {!imageUri ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Subir imagen: ${label}`}
          onPress={pickImage}
          disabled={isLoading}
          className="h-44 w-full items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-primary bg-primary-tint active:opacity-80"
        >
          {isLoading ? (
            <ActivityIndicator color={colors.primary.dark} />
          ) : (
            <>
              <ImagePlus size={28} color={colors.primary.dark} strokeWidth={2} />
              <Text className="font-semibold text-sm text-primary-dark">Elegir imagen</Text>
            </>
          )}
        </Pressable>
      ) : (
        <View>
          <Image source={{ uri: imageUri }} style={{ width: '100%', height: 176, borderRadius: 24 }} resizeMode="cover" accessibilityLabel={label} />
          <View className="absolute right-3 top-3">
            <IconButton icon={Trash2} label={`Quitar imagen: ${label}`} onPress={removeImage} />
          </View>
        </View>
      )}
      {validationMessage && look ? (
        <View className="mt-2 flex-row items-center gap-1.5">
          <look.icon size={16} color={look.color} strokeWidth={2.25} />
          <Text className={`flex-1 text-sm ${look.text}`}>{validationMessage}</Text>
        </View>
      ) : null}
    </View>
  );
}
