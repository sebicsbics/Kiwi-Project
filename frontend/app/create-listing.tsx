import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useState } from 'react';
import { ImagePlus, X } from 'lucide-react-native';
import { router, useNavigation } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ActionBar, Button, Input, ScreenHeader, Text } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { publishContract, ContractServiceError } from '@/services/contracts';
import { CONDITION_LABELS, conditionToEnum } from '@/utils/conditions';
import { parseToCents } from '@/utils/money';
import { useSingleFlight } from '@/lib/singleFlight';
import colors from '@/theme/colors.json';

export default function CreateListingScreen() {
  const { user } = useAuth();
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const singleFlight = useSingleFlight();
  const navigation = useNavigation();
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState('');
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const pickImage = async () => {
    if (photos.length >= 10) {
      Alert.alert('Límite alcanzado', 'Puedes agregar hasta 10 fotos');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.8,
      selectionLimit: 10 - photos.length,
    });

    if (!result.canceled) {
      setPhotos([...photos, ...result.assets]);
    }
  };

  const removePhoto = (index: number) => {
    setPhotos(photos.filter((_, i) => i !== index));
  };

  const handlePublish = () =>
    singleFlight(async () => {
      const cleanTitle = title.trim();
      const cents = parseToCents(price);
      const conditionEnum = conditionToEnum(condition);
      if (!cleanTitle || !price || !conditionEnum) {
        Alert.alert('Campos requeridos', 'Por favor completa todos los campos obligatorios');
        return;
      }
      if (cleanTitle.length < 3 || cleanTitle.length > 120) {
        Alert.alert('Título no válido', 'El título debe tener entre 3 y 120 caracteres');
        return;
      }
      if (cents === null) {
        Alert.alert('Precio no válido', 'Ingresa un precio mayor a cero, sin separador de miles. Por ejemplo: 4250 o 4250,50');
        return;
      }
      if (description.length > 4000) {
        Alert.alert('Descripción muy larga', 'La descripción admite hasta 4000 caracteres');
        return;
      }
      if (photos.length === 0) {
        Alert.alert('Fotos requeridas', 'Por favor agrega al menos una foto del producto');
        return;
      }
      if (!user) return;

      setIsLoading(true);
      try {
        const contract = await publishContract(user.id, {
          title: cleanTitle,
          description,
          priceCents: cents,
          condition: conditionEnum,
          photos,
        });
        // The contract is already published; if the user left meanwhile it still shows in Inicio.
        if (navigation.isFocused()) {
          router.replace({
            pathname: '/contract-created',
            params: { contractId: contract.id, accessCode: contract.access_code },
          });
        }
      } catch (error) {
        Alert.alert('Error', error instanceof ContractServiceError ? error.message : 'Ocurrió un error. Inténtalo de nuevo.');
      } finally {
        setIsLoading(false);
      }
    });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 bg-surface">
      <ScreenHeader title="Vender un producto" />
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-6 pb-8 pt-2"
      >
        <View>
          <View className="mb-2 flex-row items-center justify-between px-5">
            <Text className="font-medium text-sm text-ink">Fotos</Text>
            <Text className="text-sm text-muted">{photos.length} de 10</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3 px-5">
            {photos.length < 10 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Agregar fotos"
                onPress={pickImage}
                className="h-32 w-32 items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-primary bg-primary-tint active:opacity-80"
              >
                <ImagePlus size={26} color={colors.primary.dark} strokeWidth={2} />
                <Text className="font-semibold text-sm text-primary-dark">Agregar</Text>
              </Pressable>
            )}
            {photos.map((photo, index) => (
              <View key={`${photo.uri}-${index}`}>
                <Image source={{ uri: photo.uri }} style={{ width: 128, height: 128, borderRadius: 24 }} accessibilityLabel={`Foto ${index + 1}`} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar foto ${index + 1}`}
                  onPress={() => removePhoto(index)}
                  className="absolute right-0 top-0 h-11 w-11 items-center justify-center"
                >
                  <View className="h-7 w-7 items-center justify-center rounded-full bg-ink/80">
                    <X size={16} color="#FFFFFF" strokeWidth={2.5} />
                  </View>
                </Pressable>
                {index === 0 && (
                  <View className="absolute bottom-2 left-2 rounded-full bg-primary px-2.5 py-1">
                    <Text className="font-semibold text-xs text-ink">Principal</Text>
                  </View>
                )}
              </View>
            ))}
          </ScrollView>
        </View>

        <View className="gap-5 px-5">
          <Input label="Título" placeholder="Bicicleta de montaña aro 29" value={title} onChangeText={setTitle} maxLength={120} />
          <Input
            label="Precio en bolivianos"
            placeholder="4250,50"
            helper="Sin separador de miles"
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            className="font-display text-xl"
          />
          <View accessibilityRole="radiogroup">
            <Text className="mb-2 font-medium text-sm text-ink">Estado del producto</Text>
            <View className="flex-row flex-wrap gap-2">
              {CONDITION_LABELS.map((label) => {
                const selected = condition === label;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setCondition(label)}
                    className={`min-h-11 justify-center rounded-full border px-4 ${selected ? 'border-ink bg-ink' : 'border-line bg-white active:bg-surface'}`}
                  >
                    <Text className={`font-medium text-sm ${selected ? 'text-white' : 'text-ink'}`}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Input
            label="Descripción (opcional)"
            placeholder="Cuenta cómo está, qué incluye y cómo lo entregas"
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
            className="h-32"
          />
        </View>
      </ScrollView>
      <ActionBar>
        <Button size="lg" onPress={handlePublish} loading={isLoading}>Publicar</Button>
      </ActionBar>
    </KeyboardAvoidingView>
  );
}
