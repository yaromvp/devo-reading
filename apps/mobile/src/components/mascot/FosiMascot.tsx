import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { getMascotMoodMeta, type MascotMood } from '@reading-devo/shared';
import { useTheme } from '@/context/ThemeContext';
import { FOSI_MOOD_ASSETS } from './fosiAssets';

export interface FosiMascotProps {
  mood?: MascotMood;
  size?: number;
  framed?: boolean;
  animated?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function FosiMascot({
  mood = 'morning',
  size = 72,
  framed = true,
  animated = false,
  style,
  accessibilityLabel,
}: FosiMascotProps) {
  const { colors, isDark } = useTheme();
  const [reduceMotion, setReduceMotion] = useState(false);

  const translateY = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => undefined);

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      setReduceMotion(enabled);
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    translateY.setValue(0);
    translateX.setValue(0);
    scale.setValue(1);

    if (!animated || reduceMotion) {
      return;
    }

    let animation: Animated.CompositeAnimation;

    if (mood === 'completed') {
      animation = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(translateY, {
              toValue: -4,
              duration: 500,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(scale, {
              toValue: 1.05,
              duration: 500,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(translateY, {
              toValue: 0,
              duration: 550,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(scale, {
              toValue: 1,
              duration: 550,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
          Animated.delay(1400),
        ])
      );
    } else if (mood === 'evening') {
      // Leve tiritar tierno
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(translateX, {
            toValue: -1.8,
            duration: 90,
            useNativeDriver: true,
          }),
          Animated.timing(translateX, {
            toValue: 1.8,
            duration: 90,
            useNativeDriver: true,
          }),
          Animated.timing(translateX, {
            toValue: -1.2,
            duration: 90,
            useNativeDriver: true,
          }),
          Animated.timing(translateX, {
            toValue: 0,
            duration: 90,
            useNativeDriver: true,
          }),
          Animated.delay(2400),
        ])
      );
    } else if (mood === 'late_night') {
      // Pulso débil de brasita
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(scale, {
            toValue: 0.96,
            duration: 950,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(scale, {
            toValue: 1.02,
            duration: 950,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );
    } else {
      // Flotación suave para morning / afternoon
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(translateY, {
            toValue: -2.5,
            duration: 1400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(translateY, {
            toValue: 0,
            duration: 1400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );
    }

    animation.start();
    return () => {
      animation.stop();
    };
  }, [animated, mood, reduceMotion, scale, translateX, translateY]);

  const borderRadius = Math.round(size * 0.26);
  const meta = getMascotMoodMeta(mood);
  const resolvedLabel = accessibilityLabel ?? `Fósi: ${meta.label}`;

  const frameBorderColor =
    mood === 'completed'
      ? colors.primaryBorder
      : mood === 'late_night'
        ? colors.dangerBorder
        : mood === 'evening'
          ? colors.warningBorder
          : isDark
            ? colors.border
            : colors.accentBorder;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={resolvedLabel}
      style={[
        styles.wrapper,
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: '#FBF9F4',
        },
        framed && {
          borderWidth: size >= 64 ? 1.5 : 1,
          borderColor: frameBorderColor,
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          styles.animatedFill,
          {
            transform: [{ translateY }, { translateX }, { scale }],
          },
        ]}
      >
        <Image
          source={FOSI_MOOD_ASSETS[mood]}
          style={[
            styles.image,
            {
              width: size,
              height: size,
            },
          ]}
          resizeMode="cover"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  animatedFill: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    transform: [{ scale: 1.18 }],
  },
});
