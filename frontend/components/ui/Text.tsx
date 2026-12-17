import { Text as RNText, type TextProps } from 'react-native';

/** App text: Inter regular unless a font-* class picks another family (fonts are static files, there is no fontWeight). */
export function Text({ className = '', ...props }: TextProps) {
  return <RNText className={/\bfont-/.test(className) ? className : `font-sans ${className}`} {...props} />;
}
