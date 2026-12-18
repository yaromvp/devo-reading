import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileHeaderButton } from '@/components/profile/ProfileHeaderButton';
import { useTheme } from '@/context/ThemeContext';
import { Fonts } from '@/theme/typography';

function TabIcon({
  name,
  activeName,
  focused,
  color,
  size,
  pillBg,
}: {
  name: keyof typeof Ionicons.glyphMap;
  activeName: keyof typeof Ionicons.glyphMap;
  focused: boolean;
  color: string;
  size: number;
  pillBg: string;
}) {
  return (
    <View style={[styles.iconPill, focused && { backgroundColor: pillBg }]}>
      <Ionicons name={focused ? activeName : name} size={size - 2} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(8, insets.bottom);

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: {
          color: colors.textPrimary,
          fontFamily: Fonts.headingBold,
          fontWeight: '700',
        },
        headerShadowVisible: false,
        headerRight: () => <ProfileHeaderButton />,
        tabBarActiveTintColor: colors.primaryText,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarAllowFontScaling: false,
        tabBarItemStyle: {
          paddingHorizontal: 0,
          minWidth: 0,
        },
        tabBarIconStyle: {
          width: 48,
          height: 28,
        },
        tabBarLabel: ({ color, children }) => (
          <Text
            style={[styles.tabLabel, { color }]}
            numberOfLines={1}
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
          >
            {children}
          </Text>
        ),
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          minHeight: 60 + bottomInset,
          paddingTop: 6,
          paddingBottom: bottomInset,
        },
        sceneStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Hoy',
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name="sunny-outline"
              activeName="sunny"
              focused={focused}
              size={size}
              color={color ? String(color) : colors.textSecondary}
              pillBg={colors.primaryLight}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendario',
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name="calendar-outline"
              activeName="calendar"
              focused={focused}
              size={size}
              color={color ? String(color) : colors.textSecondary}
              pillBg={colors.primaryLight}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="plans"
        options={{
          title: 'Planes',
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name="layers-outline"
              activeName="layers"
              focused={focused}
              size={size}
              color={color ? String(color) : colors.textSecondary}
              pillBg={colors.primaryLight}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="yearly"
        options={{
          title: 'Biblia',
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name="book-outline"
              activeName="book"
              focused={focused}
              size={size}
              color={color ? String(color) : colors.textSecondary}
              pillBg={colors.primaryLight}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="prayers"
        options={{
          title: 'Oración',
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => (
            <TabIcon
              name="heart-outline"
              activeName="heart"
              focused={focused}
              size={size}
              color={color ? String(color) : colors.textSecondary}
              pillBg={colors.primaryLight}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    width: 48,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: 10.5,
    includeFontPadding: false,
    textAlign: 'center',
    width: '100%',
    marginTop: 2,
  },
});
