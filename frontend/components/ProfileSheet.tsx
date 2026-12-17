import { Modal, Pressable, View } from 'react-native';
import { BadgeCheck, ChevronRight, LogOut, X } from 'lucide-react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/contexts/AuthContext';
import { Badge, Button, IconButton, Text } from '@/components/ui';
import type { Tone } from '@/utils/contractStatus';
import colors from '@/theme/colors.json';

const KYC: Record<string, { text: string; tone: Tone }> = {
  not_submitted: { text: 'No verificado', tone: 'warning' },
  pending: { text: 'En revisión', tone: 'info' },
  verified: { text: 'Verificado', tone: 'success' },
  rejected: { text: 'Rechazado', tone: 'danger' },
};

export default function ProfileSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { user, logout } = useAuth();
  const { bottom } = useSafeAreaInsets();
  if (!user) return null;

  // null means the status could not be read: never show it as "No verificado".
  const kyc = user.kyc_status ? KYC[user.kyc_status] : { text: 'Estado no disponible', tone: 'neutral' as const };
  const canVerify = user.kyc_status === 'not_submitted' || user.kyc_status === 'rejected';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable accessibilityLabel="Cerrar perfil" onPress={onClose} className="absolute inset-0 bg-ink/50" />
        <View className="rounded-t-[32px] bg-white px-5 pt-5" style={{ paddingBottom: bottom + 20 }}>
          <View className="flex-row items-start gap-4">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-primary">
              <Text className="font-display text-2xl text-ink">{(user.full_name || user.email)[0].toUpperCase()}</Text>
            </View>
            <View className="flex-1 gap-1">
              <Text className="font-display text-xl text-ink">{user.full_name || user.email}</Text>
              <Text className="mb-1 text-sm text-muted">{user.email}</Text>
              <Badge tone={kyc.tone}>{kyc.text}</Badge>
            </View>
            <IconButton icon={X} label="Cerrar" onPress={onClose} />
          </View>

          {canVerify && (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                router.push('/kyc-verification');
              }}
              className="mt-6 flex-row items-center gap-3 rounded-3xl bg-primary-tint p-4 active:opacity-80"
            >
              <BadgeCheck size={24} color={colors.primary.dark} strokeWidth={2} />
              <View className="flex-1">
                <Text className="font-semibold text-base text-ink">Verifica tu identidad</Text>
                <Text className="text-sm text-muted">Sube tu documento y una foto de tu rostro</Text>
              </View>
              <ChevronRight size={20} color={colors.muted} />
            </Pressable>
          )}

          <Button
            variant="danger"
            icon={LogOut}
            className="mt-6"
            onPress={() => {
              onClose();
              logout(); // the root layout guard redirects to /login once the session is gone
            }}
          >
            Cerrar sesión
          </Button>
        </View>
      </View>
    </Modal>
  );
}
