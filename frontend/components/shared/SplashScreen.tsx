import { View, Image } from 'react-native';

export function SplashScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-white">
      <Image
        source={require('@/assets/images/logo-Kiwi.png')}
        style={{ width: 240, height: 142 }}
        resizeMode="contain"
        accessibilityLabel="Kiwi"
      />
    </View>
  );
}
