import { Image, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import type { PlanCategory } from '@reading-devo/shared';
import { useTheme } from '@/context/ThemeContext';

interface PlanCoverIllustrationProps {
  category: PlanCategory;
  coverImageUrl?: string | null;
  variant?: 'banner' | 'thumbnail';
  height?: number;
}

/**
 * Portada visual para planes de lectura:
 * - Si el plan trae `coverImageUrl` desde el CMS, la renderiza directamente.
 * - Si no, dibuja una ilustración vectorial cálida en SVG acorde a `PlanCategory` (100% offline).
 */
export function PlanCoverIllustration({
  category,
  coverImageUrl,
  variant = 'banner',
  height,
}: PlanCoverIllustrationProps) {
  const { colors } = useTheme();
  const resolvedHeight = height ?? (variant === 'banner' ? 140 : 96);

  if (coverImageUrl && coverImageUrl.trim().length > 0) {
    return (
      <View
        style={[
          styles.wrapper,
          variant === 'thumbnail' ? styles.thumbBox : styles.bannerBox,
          { height: resolvedHeight, backgroundColor: colors.primaryLight },
        ]}
      >
        <Image
          source={{ uri: coverImageUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.wrapper,
        variant === 'thumbnail' ? styles.thumbBox : styles.bannerBox,
        { height: resolvedHeight },
      ]}
    >
      {renderCategorySvg(category)}
    </View>
  );
}

function renderCategorySvg(category: PlanCategory) {
  switch (category) {
    case 'book_study':
      // Pergamino dorado cálido con hojas de olivo
      return (
        <Svg width="100%" height="100%" viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <LinearGradient id="bsBg" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0%" stopColor="#FDF6E7" />
              <Stop offset="100%" stopColor="#F5E1B8" />
            </LinearGradient>
            <LinearGradient id="scrollGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#FFFBF0" />
              <Stop offset="100%" stopColor="#F1D49B" />
            </LinearGradient>
          </Defs>
          <Rect width="240" height="160" fill="url(#bsBg)" />
          <Circle cx="195" cy="34" r="34" fill="#F59E0B" opacity={0.14} />
          <Circle cx="44" cy="132" r="28" fill="#1F8A5B" opacity={0.12} />
          {/* Ramas de olivo */}
          <Path
            d="M46 116 Q72 86 98 62 M60 98 Q48 86 58 76 M74 84 Q88 86 84 72"
            stroke="#2E7D5B"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            opacity={0.75}
          />
          <Path
            d="M196 118 Q170 92 146 66 M182 102 Q196 92 184 82"
            stroke="#2E7D5B"
            strokeWidth="3.5"
            strokeLinecap="round"
            fill="none"
            opacity={0.75}
          />
          {/* Pergamino central */}
          <Rect x="72" y="34" width="96" height="92" rx="12" fill="url(#scrollGrad)" stroke="#C68B59" strokeWidth="3" />
          <Rect x="64" y="28" width="112" height="16" rx="8" fill="#D99B52" />
          <Rect x="64" y="116" width="112" height="16" rx="8" fill="#D99B52" />
          <Path d="M92 64 H148 M92 80 H142 M92 96 H132" stroke="#92400E" strokeWidth="3" strokeLinecap="round" opacity={0.45} />
        </Svg>
      );

    case 'thematic':
      // Olas serenas en tonos teal con rama de olivo flotando
      return (
        <Svg width="100%" height="100%" viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <LinearGradient id="thBg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#E6F7F7" />
              <Stop offset="55%" stopColor="#CBEFEF" />
              <Stop offset="100%" stopColor="#8FD7D6" />
            </LinearGradient>
          </Defs>
          <Rect width="240" height="160" fill="url(#thBg)" />
          <Circle cx="120" cy="48" r="32" fill="#FFF7E0" opacity={0.85} />
          {/* Rama de olivo serena */}
          <Path
            d="M92 60 Q120 42 152 38"
            stroke="#1F8A5B"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          <Path d="M108 50 Q106 36 118 42 Z" fill="#1F8A5B" opacity={0.85} />
          <Path d="M126 44 Q128 30 139 38 Z" fill="#1F8A5B" opacity={0.85} />
          <Path d="M118 52 Q128 60 132 48 Z" fill="#2E9E6E" opacity={0.8} />
          {/* Olas */}
          <Path d="M0 104 Q60 88 120 104 T240 104 V160 H0 Z" fill="#28A9A8" opacity={0.45} />
          <Path d="M0 122 Q60 108 120 122 T240 122 V160 H0 Z" fill="#0EA5A4" opacity={0.6} />
          <Path d="M0 138 Q60 128 120 138 T240 138 V160 H0 Z" fill="#0F766E" opacity={0.55} />
        </Svg>
      );

    case 'church':
      // Farol cálido iluminando un bosque nocturno sereno
      return (
        <Svg width="100%" height="100%" viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <LinearGradient id="chBg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#1B2E3C" />
              <Stop offset="100%" stopColor="#21463E" />
            </LinearGradient>
          </Defs>
          <Rect width="240" height="160" fill="url(#chBg)" />
          <Circle cx="120" cy="86" r="56" fill="#F59E0B" opacity={0.18} />
          <Circle cx="120" cy="86" r="34" fill="#FBBF24" opacity={0.28} />
          <Circle cx="52" cy="30" r="2.5" fill="#FEF3C7" opacity={0.8} />
          <Circle cx="188" cy="38" r="2" fill="#FEF3C7" opacity={0.7} />
          <Circle cx="164" cy="24" r="1.5" fill="#FEF3C7" opacity={0.7} />
          {/* Silueta de hojas laterales */}
          <Path d="M0 160 Q28 100 62 124 Q34 140 20 160 Z" fill="#14332A" />
          <Path d="M240 160 Q212 100 178 124 Q206 140 220 160 Z" fill="#14332A" />
          {/* Farol */}
          <Path d="M104 54 H136 L130 44 H110 Z" fill="#111916" />
          <Rect x="102" y="54" width="36" height="58" rx="8" fill="#FEF3C7" stroke="#92400E" strokeWidth="3.5" />
          <Circle cx="120" cy="83" r="12" fill="#F59E0B" opacity={0.85} />
          <Rect x="98" y="112" width="44" height="10" rx="4" fill="#111916" />
        </Svg>
      );

    case 'seasonal':
      // Cielo dorado estrellado con montañas y destello
      return (
        <Svg width="100%" height="100%" viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <LinearGradient id="seBg" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#2D3A59" />
              <Stop offset="60%" stopColor="#7C5A68" />
              <Stop offset="100%" stopColor="#F4B27A" />
            </LinearGradient>
          </Defs>
          <Rect width="240" height="160" fill="url(#seBg)" />
          <Circle cx="120" cy="48" r="18" fill="#FEF3C7" opacity={0.9} />
          <Path d="M120 18 L124 42 L148 48 L124 54 L120 78 L116 54 L92 48 L116 42 Z" fill="#FFFBEB" />
          <Path d="M0 132 L68 82 L126 124 L178 76 L240 128 V160 H0 Z" fill="#1E3A34" opacity={0.88} />
          <Path d="M0 144 Q80 116 156 138 T240 132 V160 H0 Z" fill="#152B26" />
        </Svg>
      );

    case 'chronological':
    case 'yearly':
    default:
      // Amanecer cálido sobre colinas verdes y sendero (portada principal de Stitch)
      return (
        <Svg width="100%" height="100%" viewBox="0 0 360 160" preserveAspectRatio="xMidYMid slice">
          <Defs>
            <LinearGradient id="yrSky" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#FBB884" />
              <Stop offset="55%" stopColor="#FCE4B8" />
              <Stop offset="100%" stopColor="#E6F4EA" />
            </LinearGradient>
          </Defs>
          <Rect width="360" height="160" fill="url(#yrSky)" />
          <Circle cx="180" cy="76" r="34" fill="#F59E0B" opacity={0.9} />
          <Circle cx="180" cy="76" r="48" fill="#FCD34D" opacity={0.28} />
          {/* Colinas traseras */}
          <Path d="M0 98 Q84 62 174 96 T360 88 V160 H0 Z" fill="#77B988" />
          {/* Colina izquierda y derecha */}
          <Path d="M0 114 Q108 78 212 126 T360 106 V160 H0 Z" fill="#2E8B5C" />
          <Path d="M0 136 Q130 110 248 134 T360 122 V160 H0 Z" fill="#1F6F49" />
          {/* Sendero dorado hacia el amanecer */}
          <Path
            d="M148 160 Q168 132 184 118 Q194 108 178 96"
            stroke="#F6D7A7"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
            opacity={0.92}
          />
        </Svg>
      );
  }
}

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
  },
  bannerBox: {
    width: '100%',
  },
  thumbBox: {
    width: 92,
    borderRadius: 14,
  },
});
