import { View, Text, ScrollView, Pressable, Image, Alert, ActivityIndicator } from 'react-native';
import { useState } from 'react';
import { ArrowLeft, ImagePlus, ChevronDown, MapPin } from 'lucide-react-native';
import { router, useNavigation } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Input } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { publishContract, ContractServiceError } from '@/services/contracts';
import { CONDITION_LABELS, conditionToEnum } from '@/utils/conditions';
import { parseToCents } from '@/utils/money';
import { useSingleFlight } from '@/lib/singleFlight';

export default function CreateListingScreen() {
  const { user } = useAuth();
  const [photos, setPhotos] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const singleFlight = useSingleFlight();
  const navigation = useNavigation();
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState('');
  const [description, setDescription] = useState('');
  const [showConditionPicker, setShowConditionPicker] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const pickImage = async () => {
    if (photos.length >= 10) {
      Alert.alert('Limit reached', 'You can only add up to 10 photos');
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
        Alert.alert('Precio no válido', 'Ingresa un precio mayor a cero, por ejemplo 150 o 150.50');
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
    <View className="flex-1 bg-white">
      {/* Header */}
      <View className="pt-12 px-4 pb-4 border-b border-gray-200">
        <View className="flex-row items-center justify-between">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver"
            onPress={() => router.back()}
            className="p-2"
          >
            <ArrowLeft size={24} color="#1A3044" strokeWidth={2} />
          </Pressable>
          <Text className="text-xl font-semibold text-gray-900">
            New listing
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Publicar" onPress={handlePublish} disabled={isLoading}>
            {isLoading ? (
              <ActivityIndicator size="small" color="#00B4D8" />
            ) : (
              <Text className="text-base font-semibold text-primary">
                Publicar
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        {/* Seller Info */}
        {user && (
          <View className="flex-row items-center px-4 py-4 border-b border-gray-100">
            <View className="w-12 h-12 rounded-full bg-primary items-center justify-center">
              <Text className="text-white text-xl font-bold">
                {(user.full_name || user.email)[0].toUpperCase()}
              </Text>
            </View>
            <View className="ml-3 flex-1">
              <Text className="text-base font-semibold text-gray-900">
                {user.full_name || user.email}
              </Text>
            </View>
          </View>
        )}

        {/* Add Photos Section */}
        <View className="px-4 py-6 items-center">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Agregar fotos"
            onPress={pickImage}
            className="w-24 h-24 rounded-full bg-gray-100 items-center justify-center mb-3"
          >
            <ImagePlus size={32} color="#1A3044" strokeWidth={2} />
          </Pressable>
          <Text className="text-base font-semibold text-gray-900 mb-1">
            Add photos
          </Text>
          <Text className="text-sm text-gray-600 text-center">
            Photos: {photos.length}/10 · Choose your listing&apos;s main photo first.
          </Text>

          {/* Photo Grid */}
          {photos.length > 0 && (
            <View className="w-full mt-4 flex-row flex-wrap gap-2">
              {photos.map((photo, index) => (
                <Pressable
                  key={`${photo.uri}-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Quitar foto ${index + 1}`}
                  onPress={() => removePhoto(index)}
                  className="relative"
                >
                  <Image
                    source={{ uri: photo.uri }}
                    className="w-20 h-20 rounded-lg"
                  />
                  <View className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/50 items-center justify-center">
                    <Text className="text-white text-xs font-bold">×</Text>
                  </View>
                  {index === 0 && (
                    <View className="absolute bottom-1 left-1 px-2 py-0.5 bg-primary rounded">
                      <Text className="text-white text-xs font-semibold">Main</Text>
                    </View>
                  )}
                </Pressable>
              ))}
            </View>
          )}
        </View>

        {/* Form Fields */}
        <View className="px-4 pb-6 gap-4">
          {/* Title */}
          <Input
            placeholder="Title"
            value={title}
            onChangeText={setTitle}
          />

          {/* Price */}
          <Input
            placeholder="Price"
            value={price}
            onChangeText={setPrice}
            keyboardType="numeric"
          />

          {/* Condition Dropdown */}
          <Pressable
            onPress={() => setShowConditionPicker(!showConditionPicker)}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-white flex-row items-center justify-between"
          >
            <Text className={condition ? 'text-gray-900' : 'text-gray-400'}>
              {condition || 'Condition'}
            </Text>
            <ChevronDown size={20} color="#9CA3AF" strokeWidth={2} />
          </Pressable>

          {/* Condition Options */}
          {showConditionPicker && (
            <View className="border border-gray-200 rounded-lg overflow-hidden">
              {CONDITION_LABELS.map((cond) => (
                <Pressable
                  key={cond}
                  onPress={() => {
                    setCondition(cond);
                    setShowConditionPicker(false);
                  }}
                  className="px-4 py-3 border-b border-gray-100 active:bg-gray-50"
                >
                  <Text className="text-base text-gray-900">{cond}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {/* Description */}
          <View>
            <Input
              placeholder="Description"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              className="h-24"
              style={{ textAlignVertical: 'top' }}
            />
            <Text className="text-sm text-gray-500 mt-1">Optional</Text>
          </View>

          {/* Location */}
          <View className="mt-4">
            <Text className="text-lg font-bold text-gray-900 mb-2">
              Location
            </Text>
            <View className="flex-row items-center gap-2">
              <MapPin size={20} color="#6B7280" strokeWidth={2} />
              <Text className="text-base text-gray-600">
                Cochabamba, Bolivia
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}