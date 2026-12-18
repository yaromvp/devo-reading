import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';
import { Fonts } from '@/theme/typography';

interface ProgressRingProps {
  /** Porcentaje de 0 a 100 */
  percentage: number;
  /** Diámetro exterior en px */
  size?: number;
  /** Grosor del trazo en px */
  strokeWidth?: number;
  /** Color del arco de progreso (por defecto `colors.primary`) */
  progressColor?: string;
  /** Color del anillo de fondo (por defecto `colors.surfaceMuted`) */
  trackColor?: string;
  /** Etiqueta principal centrada (por defecto `${Math.round(percentage)}%`) */
  centerLabel?: string;
  /** Subtítulo pequeño debajo del porcentaje (ej. "2 de 3") */
  centerSublabel?: string;
  /** Mostrar badge circular de check en la esquina inferior derecha */
  showCheckBadge?: boolean;
  /** Tamaño de fuente del porcentaje */
  labelFontSize?: number;
}

export function ProgressRing({
  percentage,
  size = 92,
  strokeWidth = 8,
  progressColor,
  trackColor,
  centerLabel,
  centerSublabel,
  showCheckBadge = false,
  labelFontSize,
}: ProgressRingProps) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percentage) ? percentage : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const activeColor = progressColor ?? colors.primary;
  const bgColor = trackColor ?? colors.surfaceMuted;
  const computedLabelSize = labelFontSize ?? (size >= 84 ? 22 : 14);
  const badgeSize = Math.max(22, Math.round(size * 0.28));

  return (
    <View style={[styles.container, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={bgColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {clamped > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={activeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="none"
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
          />
        ) : null}
      </Svg>

      <View style={styles.centerContent} pointerEvents="none">
        <Text
          style={[
            styles.centerLabel,
            { color: colors.textPrimary, fontSize: computedLabelSize },
          ]}
          numberOfLines={1}
          allowFontScaling={false}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {centerLabel ?? `${Math.round(clamped)}%`}
        </Text>
        {centerSublabel ? (
          <Text
            style={[styles.centerSublabel, { color: colors.textSecondary }]}
            numberOfLines={1}
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {centerSublabel}
          </Text>
        ) : null}
      </View>

      {showCheckBadge ? (
        <View
          style={[
            styles.checkBadge,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
              backgroundColor: clamped > 0 ? activeColor : colors.surfaceMuted,
              borderColor: colors.surface,
            },
          ]}
        >
          <Ionicons
            name="checkmark"
            size={Math.round(badgeSize * 0.58)}
            color={clamped > 0 ? colors.onPrimary : colors.textMuted}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  centerContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  centerLabel: {
    fontFamily: Fonts.headingBold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
    includeFontPadding: false,
    textAlign: 'center',
    width: '100%',
  },
  centerSublabel: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    marginTop: 1,
    includeFontPadding: false,
    textAlign: 'center',
    width: '100%',
  },
  checkBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
