import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HomeSectionIcon, type HomeSectionKey } from '@/components/home/HomeSectionIcons';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

export interface HomeSectionCardProps {
  section: HomeSectionKey;
  title: string;
  subtitle: string;
  badgeText?: string | null;
  badgeTone?: 'primary' | 'accent' | 'prayer' | 'grace';
  onPress: () => void;
}

export function HomeSectionCard({
  section,
  title,
  subtitle,
  badgeText,
  badgeTone = 'primary',
  onPress,
}: HomeSectionCardProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const badgeColors = getBadgeColors(colors, badgeTone);
  const accentBorder = getCardBorderTint(colors, section);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      style={({ pressed }) => [
        styles.card,
        { borderColor: accentBorder },
        pressed && styles.cardPressed,
      ]}
    >
      {badgeText ? (
        <View
          style={[
            styles.badge,
            {
              backgroundColor: badgeColors.bg,
              borderColor: badgeColors.border,
            },
          ]}
        >
          <Text
            style={[styles.badgeText, { color: badgeColors.text }]}
            numberOfLines={1}
          >
            {badgeText}
          </Text>
        </View>
      ) : null}

      <View style={styles.iconWrap}>
        <HomeSectionIcon section={section} size={66} />
      </View>

      <View style={styles.textBlock}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

function getCardBorderTint(colors: ThemeColors, section: HomeSectionKey): string {
  switch (section) {
    case 'today':
      return colors.accentBorder;
    case 'calendar':
      return colors.graceBorder;
    case 'plans':
    case 'bible':
    case 'community':
      return colors.primaryBorder;
    case 'prayers':
      return colors.prayerBorder;
  }
}

function getBadgeColors(
  colors: ThemeColors,
  tone: 'primary' | 'accent' | 'prayer' | 'grace'
) {
  switch (tone) {
    case 'accent':
      return {
        bg: colors.accentSoft,
        border: colors.accentBorder,
        text: colors.accentText,
      };
    case 'prayer':
      return {
        bg: colors.prayerSoft,
        border: colors.prayerBorder,
        text: colors.prayerText,
      };
    case 'grace':
      return {
        bg: colors.graceLight,
        border: colors.graceBorder,
        text: colors.graceText,
      };
    case 'primary':
    default:
      return {
        bg: colors.primaryLight,
        border: colors.primaryBorder,
        text: colors.primaryText,
      };
  }
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: {
      flex: 1,
      minHeight: 164,
      backgroundColor: colors.surface,
      borderRadius: 24,
      borderWidth: 1,
      paddingHorizontal: 14,
      paddingTop: 18,
      paddingBottom: 16,
      alignItems: 'center',
      justifyContent: 'space-between',
      shadowColor: '#000',
      shadowOpacity: 0.05,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    cardPressed: {
      transform: [{ scale: 0.975 }],
      opacity: 0.92,
    },
    badge: {
      position: 'absolute',
      top: 10,
      right: 10,
      maxWidth: '72%',
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 8,
      paddingVertical: 3,
      zIndex: 2,
    },
    badgeText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 10.5,
      fontWeight: '700',
      includeFontPadding: false,
    },
    iconWrap: {
      marginTop: 4,
      marginBottom: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    textBlock: {
      alignItems: 'center',
      gap: 3,
      width: '100%',
    },
    title: {
      fontFamily: Fonts.headingBold,
      fontSize: 16.5,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
    },
    subtitle: {
      fontFamily: Fonts.bodyMedium,
      fontSize: 12,
      lineHeight: 16,
      color: colors.textSecondary,
      textAlign: 'center',
    },
  });
}
