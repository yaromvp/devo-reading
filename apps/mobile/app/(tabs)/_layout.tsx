import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { ProfileHeaderButton } from '@/components/profile/ProfileHeaderButton';
import { Colors } from '@/theme/colors';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: Colors.background },
        headerTitleStyle: { color: Colors.textPrimary, fontWeight: '700' },
        headerRight: () => <ProfileHeaderButton />,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textSecondary,
        tabBarStyle: { backgroundColor: Colors.surface, borderTopColor: Colors.border },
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
              color={color ? String(color) : Colors.textSecondary}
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
              color={color ? String(color) : Colors.textSecondary}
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
              color={color ? String(color) : Colors.textSecondary}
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
              color={color ? String(color) : Colors.textSecondary}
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
              color={color ? String(color) : Colors.textSecondary}
            />
          ),
        }}
      />
    </Tabs>
  );
}
