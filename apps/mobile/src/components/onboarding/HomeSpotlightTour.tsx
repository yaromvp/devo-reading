import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { FosiMascot } from '@/components/mascot/FosiMascot';
import {
  buildSpotlightCutoutPath,
  computeTooltipPlacement,
  HOME_TOUR_STEPS,
  type OnboardingTourStep,
  type OnboardingTourTargetKey,
  type SpotlightRect,
} from '@/components/onboarding/tourSteps';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

export interface HomeSpotlightTourProps {
  visible: boolean;
  steps?: readonly OnboardingTourStep[];
  measureTarget: (key: OnboardingTourTargetKey) => Promise<SpotlightRect | null>;
  ensureTargetVisible?: (key: OnboardingTourTargetKey) => Promise<void>;
  onSkip: () => void;
  onFinish: (action: 'stay' | 'go_today') => void;
}

const DEFAULT_CARD_HEIGHT = 236;

export function HomeSpotlightTour({
  visible,
  steps = HOME_TOUR_STEPS,
  measureTarget,
  ensureTargetVisible,
  onSkip,
  onFinish,
}: HomeSpotlightTourProps) {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();

  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [cardHeight, setCardHeight] = useState(DEFAULT_CARD_HEIGHT);
  const [reduceMotion, setReduceMotion] = useState(false);

  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardShift = useRef(new Animated.Value(8)).current;
  const measureSeqRef = useRef(0);

  const currentStep = steps[stepIndex] ?? steps[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => undefined);

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (visible) {
      setStepIndex(0);
    } else {
      setTargetRect(null);
    }
  }, [visible]);

  const animateCardIn = useCallback(() => {
    if (reduceMotion) {
      cardOpacity.setValue(1);
      cardShift.setValue(0);
      return;
    }
    cardOpacity.setValue(0);
    cardShift.setValue(8);
    Animated.parallel([
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(cardShift, {
        toValue: 0,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [cardOpacity, cardShift, reduceMotion]);

  useEffect(() => {
    if (!visible || !currentStep) return;

    const seq = ++measureSeqRef.current;
    let cancelled = false;

    const locate = async () => {
      if (ensureTargetVisible) {
        await ensureTargetVisible(currentStep.targetKey);
      }
      if (cancelled || seq !== measureSeqRef.current) return;

      const measured = await measureTarget(currentStep.targetKey);
      if (cancelled || seq !== measureSeqRef.current) return;

      if (measured && measured.width > 0 && measured.height > 0) {
        const pad = currentStep.holePadding ?? 6;
        setTargetRect({
          x: Math.max(4, measured.x - pad),
          y: Math.max(4, measured.y - pad),
          width: Math.min(viewportWidth - 8, measured.width + pad * 2),
          height: measured.height + pad * 2,
        });
      } else {
        setTargetRect(null);
      }
      animateCardIn();
    };

    void locate();

    return () => {
      cancelled = true;
    };
  }, [
    animateCardIn,
    currentStep,
    ensureTargetVisible,
    measureTarget,
    viewportHeight,
    viewportWidth,
    visible,
  ]);

  const cutoutPath = useMemo(
    () =>
      buildSpotlightCutoutPath(
        viewportWidth,
        viewportHeight,
        targetRect,
        currentStep?.holeRadius ?? 22
      ),
    [currentStep?.holeRadius, targetRect, viewportHeight, viewportWidth]
  );

  const tooltipPosition = useMemo(
    () =>
      computeTooltipPlacement({
        viewportHeight,
        hole: targetRect,
        estimatedCardHeight: cardHeight,
        topInset: insets.top,
        bottomInset: insets.bottom,
      }),
    [cardHeight, insets.bottom, insets.top, targetRect, viewportHeight]
  );

  if (!visible || !currentStep) return null;

  const backdropFill = isDark ? 'rgba(5, 10, 8, 0.80)' : 'rgba(15, 24, 20, 0.68)';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onSkip}
    >
      <View style={styles.root} accessibilityViewIsModal>
        <Svg
          width={viewportWidth}
          height={viewportHeight}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        >
          <Path d={cutoutPath} fill={backdropFill} fillRule="evenodd" />
        </Svg>

        {targetRect ? (
          <View
            pointerEvents="none"
            style={[
              styles.spotlightRing,
              {
                left: targetRect.x,
                top: targetRect.y,
                width: targetRect.width,
                height: targetRect.height,
                borderRadius: currentStep.holeRadius ?? 22,
                borderColor: colors.primary,
              },
            ]}
          />
        ) : null}

        <Animated.View
          onLayout={(event) => {
            const nextHeight = Math.round(event.nativeEvent.layout.height);
            if (nextHeight > 0 && Math.abs(nextHeight - cardHeight) > 4) {
              setCardHeight(nextHeight);
            }
          }}
          style={[
            styles.cardWrap,
            {
              top: tooltipPosition.top,
              opacity: cardOpacity,
              transform: [{ translateY: cardShift }],
            },
          ]}
        >
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.headerLeft}>
                <FosiMascot mood={currentStep.fosiMood} size={42} framed />
                <View style={styles.stepMeta}>
                  <Text style={styles.stepPillText}>
                    Paso {stepIndex + 1} de {steps.length}
                  </Text>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {currentStep.title}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={onSkip}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Omitir recorrido de bienvenida"
                style={({ pressed }) => [styles.skipBtn, pressed && styles.pressed]}
              >
                <Text style={styles.skipText}>Omitir</Text>
              </Pressable>
            </View>

            <Text style={styles.description}>{currentStep.description}</Text>

            <View style={styles.dotsRow} accessible={false}>
              {steps.map((step, index) => (
                <View
                  key={step.id}
                  style={[
                    styles.dot,
                    index === stepIndex && styles.dotActive,
                    index < stepIndex && styles.dotDone,
                  ]}
                />
              ))}
            </View>

            <View style={styles.actionsRow}>
              {isLast ? (
                <>
                  <Pressable
                    onPress={() => onFinish('stay')}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.secondaryBtnText}>Quedarme aquí</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onFinish('go_today')}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.primaryBtnText}>¡Empezar a leer!</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  {!isFirst ? (
                    <Pressable
                      onPress={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.secondaryBtnText}>Anterior</Text>
                    </Pressable>
                  ) : (
                    <View style={styles.spacer} />
                  )}

                  <Pressable
                    onPress={() => setStepIndex((prev) => Math.min(steps.length - 1, prev + 1))}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.primaryBtnText}>Siguiente</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    root: {
      flex: 1,
    },
    spotlightRing: {
      position: 'absolute',
      borderWidth: 2.5,
      shadowColor: '#47C98A',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.45,
      shadowRadius: 10,
      elevation: 8,
    },
    cardWrap: {
      position: 'absolute',
      left: 18,
      right: 18,
      alignItems: 'center',
    },
    card: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: colors.surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      padding: 18,
      gap: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.22,
      shadowRadius: 18,
      elevation: 10,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    stepMeta: {
      flex: 1,
      gap: 1,
    },
    stepPillText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 11,
      fontWeight: '700',
      color: colors.primaryText,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    cardTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 18,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    skipBtn: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.surfaceMuted,
    },
    skipText: {
      fontFamily: Fonts.bodySemiBold,
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    description: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 14,
      lineHeight: 20.5,
      color: colors.textSecondary,
    },
    dotsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 2,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.border,
    },
    dotDone: {
      backgroundColor: colors.primaryBorder,
    },
    dotActive: {
      width: 20,
      backgroundColor: colors.primary,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 2,
    },
    spacer: {
      flex: 1,
    },
    secondaryBtn: {
      flex: 1,
      paddingVertical: 11,
      paddingHorizontal: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    secondaryBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    primaryBtn: {
      flex: 1,
      paddingVertical: 11,
      paddingHorizontal: 14,
      borderRadius: 14,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    pressed: {
      opacity: 0.85,
    },
  });
}
