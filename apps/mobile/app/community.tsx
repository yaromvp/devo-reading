import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import type { GroupEncouragementItem, UserRole } from '@reading-devo/shared';
import { ReceivedEncouragementsBanner } from '@/components/daily/ReceivedEncouragementsBanner';
import { DiscipleshipGroupsSection } from '@/components/groups/DiscipleshipGroupsSection';
import { OfflineStatusBanner } from '@/components/offline/OfflineStatusBanner';
import { HomeBackButton } from '@/components/ui/HomeBackButton';
import { useAuth } from '@/context/AuthContext';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import {
  fetchMyUnreadEncouragements,
  markGroupEncouragementsRead,
} from '@/services/groupService';
import type { ThemeColors } from '@/theme/colors';
import { Fonts } from '@/theme/typography';

/**
 * Vista dedicada de Comunidad:
 * - Botón "+ Unirme" en la parte superior derecha para ingresar un código de invitación.
 * - Muestra directamente los grupos de discipulado a los que perteneces y ánimos recibidos.
 * - Al final, opción para solicitar ser líder (si aún no eres líder).
 */
export default function CommunityScreen() {
  const { user, profile } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [refreshing, setRefreshing] = useState(false);
  const [groupsRefreshSignal, setGroupsRefreshSignal] = useState(0);
  const [joinModalVisible, setJoinModalVisible] = useState(false);
  const [unreadEncouragements, setUnreadEncouragements] = useState<GroupEncouragementItem[]>([]);
  const requestSeqRef = useRef(0);

  const role: UserRole = profile?.role ?? 'user';

  const loadEncouragements = useCallback(async () => {
    if (!user?.id) {
      setUnreadEncouragements([]);
      return;
    }
    const seq = ++requestSeqRef.current;
    const res = await fetchMyUnreadEncouragements(10);
    if (seq === requestSeqRef.current && !res.error) {
      setUnreadEncouragements(res.data);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      setGroupsRefreshSignal((prev) => prev + 1);
      void loadEncouragements();
    }, [loadEncouragements])
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setGroupsRefreshSignal((prev) => prev + 1);
      await loadEncouragements();
    } finally {
      setRefreshing(false);
    }
  }, [loadEncouragements]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.primaryText}
            colors={[colors.primaryText]}
          />
        }
      >
        <OfflineStatusBanner />

        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <HomeBackButton />
            <Text style={styles.screenTitle}>Comunidad</Text>
          </View>

          <Pressable
            style={({ pressed }) => [styles.joinHeaderBtn, pressed && styles.btnPressed]}
            onPress={() => setJoinModalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Unirme a un grupo con código"
          >
            <Ionicons name="add" size={16} color={colors.onPrimary} />
            <Text style={styles.joinHeaderBtnText}>Unirme</Text>
          </Pressable>
        </View>

        <ReceivedEncouragementsBanner
          items={unreadEncouragements}
          onDismissOne={(id) => {
            setUnreadEncouragements((prev) => prev.filter((item) => item.id !== id));
            void markGroupEncouragementsRead([id]);
          }}
          onDismissAll={() => {
            const ids = unreadEncouragements.map((item) => item.id);
            setUnreadEncouragements([]);
            void markGroupEncouragementsRead(ids);
          }}
        />

        {user ? (
          <DiscipleshipGroupsSection
            userId={user.id}
            role={role}
            refreshSignal={groupsRefreshSignal}
            joinModalVisible={joinModalVisible}
            onCloseJoinModal={() => setJoinModalVisible(false)}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 16,
      paddingTop: 10,
      paddingBottom: 32,
      gap: 14,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flexShrink: 1,
    },
    screenTitle: {
      fontFamily: Fonts.headingBold,
      fontSize: 24,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.3,
    },
    joinHeaderBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.primary,
      borderRadius: 999,
      paddingHorizontal: 13,
      paddingVertical: 8,
    },
    joinHeaderBtnText: {
      fontFamily: Fonts.bodyBold,
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    btnPressed: {
      opacity: 0.85,
      transform: [{ scale: 0.97 }],
    },
  });
}
