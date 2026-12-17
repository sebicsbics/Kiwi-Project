import { ScrollView, Share, View } from 'react-native';
import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import { Button, SeedMark, Text } from '@/components/ui';
import colors from '@/theme/colors.json';

export default function ContractCreatedScreen() {
  const params = useLocalSearchParams();
  const { contractId, accessCode } = params;
  const { top, bottom } = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    await Clipboard.setStringAsync(accessCode as string);
    setCopied(true);
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Compra este producto en Kiwi con los fondos protegidos.\n\nCódigo: ${accessCode}`,
        title: 'Compartir producto',
      });
    } catch (error) {
      console.error('Error sharing:', error);
    }
  };

  return (
    <View className="flex-1 overflow-hidden bg-ink">
      <StatusBar style="light" />
      <View pointerEvents="none" className="absolute -right-28 -top-20"><SeedMark size={320} opacity={0.14} /></View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="w-full max-w-lg self-center px-5"
        contentContainerStyle={{ paddingTop: top + 40, paddingBottom: bottom + 24 }}
      >
        <View className="h-14 w-14 items-center justify-center rounded-2xl bg-primary">
          <Check size={28} color={colors.ink} strokeWidth={3} />
        </View>
        <Text accessibilityRole="header" className="mt-5 font-display text-3xl text-white">Tu producto está publicado</Text>
        <Text className="mt-2 text-base leading-6 text-white/80">Muestra el QR o comparte el código con tu comprador para que se una.</Text>

        <View className="mt-7 items-center rounded-[32px] bg-white p-6">
          <View accessible accessibilityLabel="Código QR para unirse al contrato">
            <QRCode value={accessCode as string} size={196} backgroundColor="white" color={colors.ink} />
          </View>
          <View className="my-5 h-px w-full bg-line" />
          <Text className="text-sm text-muted">Código de acceso</Text>
          <Text selectable numberOfLines={1} adjustsFontSizeToFit className="mt-1 font-display text-2xl tracking-widest text-ink">{accessCode}</Text>
          <Button variant="outline" icon={copied ? Check : Copy} onPress={handleCopyCode} className="mt-5 w-full">
            {copied ? 'Código copiado' : 'Copiar código'}
          </Button>
        </View>

        <View className="mt-5 gap-3">
          <Button size="lg" icon={Share2} onPress={handleShare}>Compartir</Button>
          <Button variant="outline" onPress={() => router.replace(`/product/${contractId}`)}>Ver contrato</Button>
          <Button variant="secondary" onPress={() => router.replace('/home')}>Volver al inicio</Button>
        </View>
      </ScrollView>
    </View>
  );
}
