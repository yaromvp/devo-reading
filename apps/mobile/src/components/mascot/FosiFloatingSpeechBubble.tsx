import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMascot } from '@/context/MascotContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

interface FosiFloatingSpeechBubbleProps {
  visible: boolean;
  onDismiss: () => void;
  onPressAction: () => void;
}

export function FosiFloatingSpeechBubble({
  visible,
  onDismiss,
  onPressAction,
}: FosiFloatingSpeechBubbleProps) {
  const { mood, moodMeta, hasReadToday } = useMascot();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(-6)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 170,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -6,
          duration: 170,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [opacity, translateY, visible]);

  const tonePalette = (() => {
    switch (mood) {
      case 'completed':
        return {
          bg: colors.primaryLight,
          border: colors.primaryBorder,
          accent: colors.primary,
        };
      case 'late_night':
        return {
          bg: colors.dangerSoft,
          border: colors.dangerBorder,
          accent: colors.danger,
        };
      case 'evening':
        return {
          bg: colors.warningSoft,
          border: colors.warningBorder,
          accent: colors.warning,
        };
      case 'afternoon':
        return {
          bg: colors.surface,
          border: colors.primaryBorder,
          accent: colors.primary,
        };
      default:
        return {
          bg: colors.surface,
          border: colors.accentBorder,
          accent: colors.accent,
        };
    }
  })();

  return (
    <Animated.View
      pointerEvents={visible ? 'box-none' : 'none'}
      style={[
        styles.anchorWrap,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {/* Flechita superior apuntando al ícono de Fósi */}
      <View
        style={[
          styles.pointerOuter,
          {
            backgroundColor: tonePalette.bg,
            borderColor: tonePalette.border,
          },
        ]}
      />

      <Pressable
        onPress={hasReadToday ? onDismiss : onPressAction}
        style={({ pressed }) => [
          styles.bubble,
          {
            backgroundColor: tonePalette.bg,
            borderColor: tonePalette.border,
          },
          pressed && styles.bubblePressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${moodMeta.homeTitle}. ${moodMeta.homeMessage}`}
      >
        <View style={styles.textWrap}>
          <Text style={styles.title} numberOfLines={1}>
            {moodMeta.homeTitle}
          </Text>
          <Text style={styles.message} numberOfLines={2}>
            {moodMeta.homeMessage}
          </Text>
        </View>

        {!hasReadToday ? (
          <View style={[styles.actionIcon, { backgroundColor: tonePalette.accent }]}>
            <Ionicons name="arrow-forward" size={14} color={colors.onPrimary} />
          </View>
        ) : (
          <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
        )}
      </Pressable>
    </Animated.View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    anchorWrap: {
      position: 'absolute',
      top: 58,
      left: 20,
      right: 20,
      zIndex: 40,
      alignItems: 'flex-start',
    },
    pointerOuter: {
      width: 12,
      height: 12,
      marginLeft: 13,
      marginBottom: -7,
      transform: [{ rotate: '45deg' }],
      borderTopWidth: 1,
      borderLeftWidth: 1,
      zIndex: 2,
    },
    bubble: {
      maxWidth: 320,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderRadius: 16,
      borderWidth: 1,
      paddingHorizontal: 14,
      paddingVertical: 11,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.12,
      shadowRadius: 12,
      elevation: 6,
      zIndex: 1,
    },
    bubblePressed: {
      opacity: 0.92,
    },
    textWrap: {
      flex: 1,
      gap: 2,
    },
    title: {
      fontFamily: Fonts.headingBold,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.1,
    },
    message: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      lineHeight: 16.5,
      color: colors.textSecondary,
    },
    actionIcon: {
      width: 26,
      height: 26,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
