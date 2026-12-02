import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { ProfileHeaderButton } from '@/components/profile/ProfileHeaderButton';
import { useTheme } from '@/context/ThemeContext';

export default function TabsLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { color: colors.textPrimary, fontWeight: '700' },
        headerShadowVisible: false,
        headerRight: () => <ProfileHeaderButton />,
        tabBarActiveTintColor: colors.primaryText,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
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
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="sunny-outline"
              size={size}
              color={color ? String(color) : colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendario',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="calendar-outline"
              size={size}
              color={color ? String(color) : colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="plans"
        options={{
          title: 'Planes',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="layers-outline"
              size={size}
              color={color ? String(color) : colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="yearly"
        options={{
          title: 'Biblia 66',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="book-outline"
              size={size}
              color={color ? String(color) : colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="prayers"
        options={{
          title: 'Oración',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="heart-outline"
              size={size}
              color={color ? String(color) : colors.textSecondary}
            />
          ),
        }}
      />
    </Tabs>
  );
}
