import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/context/ThemeContext';
import { Fonts } from '@/theme/typography';

interface SemicircleGaugeProps {
  /** Porcentaje de 0 a 100 */
  percentage: number;
  /** Etiqueta grande centrada (ej. "28%") */
  valueLabel: string;
  /** Subtítulo debajo del porcentaje (ej. "332 / 1,189 capítulos") */
  subtitle: string;
  /** Ancho total del arco en px */
  size?: number;
  /** Grosor del trazo en px */
  strokeWidth?: number;
}

/**
 * Medidor semicircular SVG (180°) para la vista "Mi Biblia" (estilo Stitch).
 */
export function SemicircleGauge({
  percentage,
  valueLabel,
  subtitle,
  size = 196,
  strokeWidth = 14,
}: SemicircleGaugeProps) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percentage) ? percentage : 0));

  const radius = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = radius + strokeWidth / 2;
  const height = cy + strokeWidth / 2 + 6;
  const arcLength = Math.PI * radius;
  const dashOffset = arcLength - (clamped / 100) * arcLength;

  const arcPath = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;

  return (
    <View style={[styles.container, { width: size, height: height + 10 }]}>
      <Svg width={size} height={height} viewBox={`0 0 ${size} ${height}`}>
        <Path
          d={arcPath}
          stroke={colors.surfaceMuted}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
        />
        {clamped > 0 ? (
          <Path
            d={arcPath}
            stroke={colors.primary}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${arcLength} ${arcLength}`}
            strokeDashoffset={dashOffset}
            fill="none"
          />
        ) : null}
      </Svg>

      <View style={styles.textOverlay} pointerEvents="none">
        <Text style={[styles.valueLabel, { color: colors.textPrimary }]}>{valueLabel}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'relative',
  },
  textOverlay: {
    position: 'absolute',
    bottom: 2,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 2,
  },
  valueLabel: {
    fontFamily: Fonts.headingBold,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  subtitle: {
    fontFamily: Fonts.bodyMedium,
    fontSize: 12.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
});
