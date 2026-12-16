import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { Fonts } from '@/theme/typography';

export function getAvatarInitials(name?: string | null, fallback?: string | null): string {
  const source = name?.trim() || fallback?.trim() || 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

interface UserAvatarProps {
  uri?: string | null;
  name?: string | null;
  fallbackText?: string | null;
  size: number;
  backgroundColor?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: number;
  fontSize?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Avatar circular reutilizable con foto de perfil y fallback automático a iniciales.
 */
export function UserAvatar({
  uri,
  name,
  fallbackText,
  size,
  backgroundColor,
  textColor,
  borderColor,
  borderWidth = 0,
  fontSize,
  style,
}: UserAvatarProps) {
  const { colors } = useTheme();
  const [imageFailed, setImageFailed] = useState(false);

  const cleanUri = uri?.trim() || null;

  useEffect(() => {
    setImageFailed(false);
  }, [cleanUri]);

  const showImage = Boolean(cleanUri) && !imageFailed;
  const initials = getAvatarInitials(name, fallbackText);
  const resolvedFontSize = fontSize ?? Math.max(11, Math.round(size * 0.35));

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: backgroundColor ?? colors.primaryLight,
          borderColor: borderColor ?? colors.primaryBorder,
          borderWidth,
        },
        style,
      ]}
    >
      {showImage && cleanUri ? (
        <Image
          source={{ uri: cleanUri }}
          style={styles.image}
          resizeMode="cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <Text
          style={[
            styles.initials,
            {
              color: textColor ?? colors.primaryText,
              fontSize: resolvedFontSize,
            },
          ]}
          numberOfLines={1}
        >
          {initials}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  initials: {
    fontFamily: Fonts.headingBold,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});
