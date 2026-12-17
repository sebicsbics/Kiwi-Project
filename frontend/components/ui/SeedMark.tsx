import Svg, { Ellipse } from 'react-native-svg';
import colors from '@/theme/colors.json';

/** The eight seeds of the Kiwi logo, used as a quiet background motif. */
export function SeedMark({ size, color = colors.primary.DEFAULT, opacity = 1 }: { size: number; color?: string; opacity?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" opacity={opacity}>
      {Array.from({ length: 8 }, (_, i) => (
        <Ellipse key={i} cx={50} cy={13} rx={4.6} ry={13} fill={color} transform={`rotate(${i * 45} 50 50)`} />
      ))}
    </Svg>
  );
}
