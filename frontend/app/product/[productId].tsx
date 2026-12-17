import { View, ScrollView, Text, Image, Pressable, Dimensions, ActivityIndicator } from 'react-native';
import { useState, useCallback } from 'react';
import { X, PersonStanding, MapPin, ImagePlus } from 'lucide-react-native';
import { router, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Button } from '@/components/ui';
import { getContract, photoUrl, ContractServiceError, type Contract } from '@/services/contracts';
import { formatBOB } from '@/utils/money';
import { enumToLabel } from '@/utils/conditions';
import { statusInfo } from '@/utils/contractStatus';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Helper function to format date
const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);

  if (diffHours < 1) return 'Recién publicado';
  if (diffHours < 24) return `Hace ${diffHours} hora${diffHours > 1 ? 's' : ''}`;
  if (diffDays < 7) return `Hace ${diffDays} día${diffDays > 1 ? 's' : ''}`;
  
  return date.toLocaleDateString('es-BO', { day: 'numeric', month: 'short', year: 'numeric' });
};

export default function ProductDetailScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [loaded, setLoaded] = useState<Contract | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Never render a contract that belongs to another productId.
  const contract = loaded?.id === productId ? loaded : null;

  // Refresh on every focus (e.g. coming back from payment or tracking).
  const load = useCallback(() => {
    let active = true;
    setError(null);
    getContract(productId)
      .then((data) => {
        if (!active) return;
        setLoaded(data);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof ContractServiceError ? err.message : 'No se pudo cargar el contrato');
      });
    return () => {
      active = false;
    };
  }, [productId]);
  useFocusEffect(load);

  const handleScroll = (event: any) => {
    const contentOffsetX = event.nativeEvent.contentOffset.x;
    const currentIndex = Math.round(contentOffsetX / SCREEN_WIDTH);
    setCurrentImageIndex(currentIndex);
  };

  if (!contract && !error) {
    return (
      <View className="flex-1 bg-white items-center justify-center">
        <ActivityIndicator size="large" color="#00B4D8" />
        <Text className="text-gray-600 mt-4">Cargando contrato...</Text>
      </View>
    );
  }

  if (!contract) {
    return (
      <View className="flex-1 bg-white items-center justify-center px-6">
        <Text className="text-xl font-bold text-gray-900 mb-2">Error</Text>
        <Text className="text-gray-600 text-center mb-6">{error}</Text>
        <Button
          variant="primary"
          onPress={load}
        >
          Reintentar
        </Button>
        <Pressable onPress={() => router.back()} className="py-3">
          <Text className="text-primary font-semibold">Volver</Text>
        </Pressable>
      </View>
    );
  }

  const images = contract.photos.map(photoUrl);
  const sellerName = contract.seller_name || 'Vendedor';
  const sellerInitial = sellerName[0].toUpperCase();
  const status = statusInfo(contract.status);
  // The seller needs the code only while nobody has joined yet.
  const shownCode = contract.status === 'published' ? contract.access_code : undefined;
  const canPay = contract.my_role === 'buyer' && contract.status === 'joined';
  const goTracking = () => router.push(`/contract-tracking?contractId=${contract.id}`);

  return (
    <View className="flex-1 bg-white">
      {/* Sticky Header with X button */}
      <View className="absolute top-0 left-0 right-0 z-50 pt-12 px-4 pb-4 bg-transparent">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={() => router.back()}
          className="w-10 h-10 rounded-full bg-white/90 items-center justify-center shadow-sm"
        >
          <X size={24} color="#000" strokeWidth={2} />
        </Pressable>
      </View>

      {/* Scrollable Content */}
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        {/* Image Carousel */}
        <View className="relative">
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={handleScroll}
            scrollEventThrottle={16}
          >
            {images.length === 0 ? (
              <View className="w-screen h-80 bg-gray-200 items-center justify-center">
                <ImagePlus size={48} color="#9CA3AF" strokeWidth={1.5} />
              </View>
            ) : (
              images.map((image, index) => (
                <Image
                  key={image}
                  source={{ uri: image }}
                  className="w-screen h-80"
                  resizeMode="cover"
                />
              ))
            )}
          </ScrollView>

          {/* Pagination Dots */}
          <View className="absolute bottom-4 left-0 right-0 flex-row justify-center items-center gap-2">
            {images.map((_, index) => (
              <View
                key={index}
                className={`h-2 rounded-full ${
                  index === currentImageIndex
                    ? 'w-6 bg-white'
                    : 'w-2 bg-white/50'
                }`}
              />
            ))}
          </View>
        </View>

        {/* Product Information */}
        <View className="px-4 pt-4">
          <Text className="text-2xl font-bold text-gray-900 mb-2">
            {contract.title}
          </Text>
          <Text className="text-2xl font-bold text-gray-900 mb-3">
            {formatBOB(contract.price_cents)}
          </Text>
          <Text className="text-sm text-gray-600 mb-1">
            {formatDate(contract.created_at)}
          </Text>
          <View className="flex-row items-center gap-1 mb-2">
            <PersonStanding size={16} color="#6B7280" strokeWidth={2} />
            <Text className="text-sm text-gray-600">
              Cochabamba, Bolivia
            </Text>
          </View>
          
          {/* Status Badge */}
          <View className="flex-row items-center gap-2 mb-6">
            <View className={`px-3 py-1 rounded-full ${status.color}`}>
              <Text className="text-sm font-semibold text-white">
                {status.text}
              </Text>
            </View>
            {shownCode && (
              <View className="px-3 py-1 bg-gray-100 rounded-full">
                <Text className="text-sm font-semibold text-gray-700">
                  Código: {shownCode}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* All Content - No Tabs */}
        <View className="px-4 pb-24">
          {/* Description Section */}
          {contract.description && (
            <>
              <View className="mb-6">
                <Text className="text-lg font-bold text-gray-900 mb-3">
                  Descripción
                </Text>
                <Text className="text-base text-gray-700 leading-6">
                  {contract.description}
                </Text>
              </View>
              <View className="h-px bg-gray-200 mb-6" />
            </>
          )}

          {/* Seller Information Section */}
          <View className="mb-6">
            <Text className="text-lg font-bold text-gray-900 mb-4">
              Información del vendedor
            </Text>
            <View className="flex-row items-center gap-3">
              <View className="w-12 h-12 rounded-full bg-primary items-center justify-center">
                <Text className="text-white text-xl font-bold">
                  {sellerInitial}
                </Text>
              </View>
              <View className="flex-1">
                <Text className="text-base font-semibold text-gray-900">
                  {sellerName}
                </Text>
              </View>
            </View>
          </View>

          {/* Separator */}
          <View className="h-px bg-gray-200 mb-6" />

          {/* Details Section */}
          <View>
            <Text className="text-lg font-bold text-gray-900 mb-4">
              Detalles
            </Text>
            <View className="flex-row justify-between py-3 border-b border-gray-200">
              <Text className="text-base text-gray-600">Condición</Text>
              <Text className="text-base font-semibold text-gray-900">
                {(contract.condition && enumToLabel(contract.condition)) || '-'}
              </Text>
            </View>
            {shownCode && (
              <View className="flex-row justify-between py-3 border-b border-gray-200">
                <Text className="text-base text-gray-600">Código de Acceso</Text>
                <Text className="text-base font-semibold text-gray-900">
                  {shownCode}
                </Text>
              </View>
            )}
          </View>

          {/* Tracking Button Section */}
          <>
              <View className="h-px bg-gray-200 my-6" />
              <View>
                <Pressable
                  onPress={goTracking}
                  className="bg-primary/10 rounded-xl p-4 flex-row items-center justify-between active:opacity-70"
                >
                  <View className="flex-1">
                    <Text className="text-lg font-bold text-gray-900 mb-1">
                      Seguimiento del Contrato
                    </Text>
                    <Text className="text-sm text-gray-600">
                      Ver el estado actual de tu transacción
                    </Text>
                  </View>
                  <View className="w-10 h-10 rounded-full bg-primary items-center justify-center">
                    <MapPin size={20} color="#FFFFFF" strokeWidth={2.5} />
                  </View>
                </Pressable>
              </View>
            </>
        </View>
      </ScrollView>

      {/* Sticky Bottom Button */}
      <View className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-4 py-4">
        <View className="flex-row gap-3">
          <Button variant={canPay ? 'outline' : 'primary'} size="lg" className="flex-1" onPress={goTracking}>
            Seguimiento
          </Button>
          {canPay && (
            <Button
              variant="primary"
              size="lg"
              className="flex-1"
              onPress={() => router.push(`/payment?contractId=${contract.id}`)}
            >
              Realizar pago
            </Button>
          )}
        </View>
      </View>
    </View>
  );
}