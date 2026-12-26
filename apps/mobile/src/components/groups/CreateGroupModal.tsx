import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { ModalKeyboardView } from '@/components/ui/ModalKeyboardView';
import { buildInviteShareMessage, type Group } from '@reading-devo/shared';
import {
  createGroup,
  fetchPublishedPlansSummary,
  type GroupPlanOption,
} from '@/services/groupService';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import type { ThemeColors } from '@/theme/colors';
import { shareOrCopyMessage, showAlertMessage } from '@/utils/confirmDialog';

interface CreateGroupModalProps {
  visible: boolean;
  leaderId: string;
  onClose: () => void;
  onCreated: (group: Group) => void;
}

export function CreateGroupModal({
  visible,
  leaderId,
  onClose,
  onCreated,
}: CreateGroupModalProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [plans, setPlans] = useState<GroupPlanOption[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdGroup, setCreatedGroup] = useState<Group | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName('');
    setDescription('');
    setSelectedPlanId(null);
    setError(null);
    setCreatedGroup(null);
    setCopied(false);

    let cancelled = false;
    setLoadingPlans(true);
    fetchPublishedPlansSummary()
      .then((res) => {
        if (!cancelled) {
          setPlans(res.data);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPlans(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [visible]);

  async function handleSubmit() {
    if (name.trim().length < 3) {
      setError('Ingresa un nombre de al menos 3 caracteres.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const result = await createGroup({
        leaderId,
        name,
        description,
        activePlanId: selectedPlanId,
      });

      if (result.error || !result.data) {
        setError(result.error ?? 'No se pudo crear el grupo.');
        return;
      }

      setCreatedGroup(result.data);
      onCreated(result.data);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyCode() {
    if (!createdGroup) return;
    await Clipboard.setStringAsync(createdGroup.invite_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleShareInvite() {
    if (!createdGroup) return;
    const outcome = await shareOrCopyMessage(
      buildInviteShareMessage({
        groupName: createdGroup.name,
        inviteCode: createdGroup.invite_code,
      })
    );
    if (outcome === 'copied') {
      showAlertMessage('Invitación copiada', 'El mensaje de invitación se copió al portapapeles.');
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <ModalKeyboardView style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {createdGroup ? '¡Grupo creado!' : 'Crear grupo de discipulado'}
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>

          {createdGroup ? (
            <View style={styles.successBody}>
              <View style={styles.successIconWrap}>
                <Ionicons name="people" size={30} color={colors.primaryText} />
              </View>
              <Text style={styles.successName}>{createdGroup.name}</Text>
              <Text style={styles.successHint}>
                Comparte este código con los miembros de tu célula o congregación para que se unan desde Comunidad (+ Unirme):
              </Text>

              <View style={styles.codeBox}>
                <Text style={styles.codeLabel}>CÓDIGO DE INVITACIÓN</Text>
                <Text style={styles.codeValue}>{createdGroup.invite_code}</Text>
              </View>

              <View style={styles.successActions}>
                <Pressable style={styles.secondaryActionBtn} onPress={handleCopyCode}>
                  <Ionicons
                    name={copied ? 'checkmark-outline' : 'copy-outline'}
                    size={18}
                    color={colors.primaryText}
                  />
                  <Text style={styles.secondaryActionText}>
                    {copied ? '¡Copiado!' : 'Copiar código'}
                  </Text>
                </Pressable>
                <Pressable style={styles.primaryActionBtn} onPress={handleShareInvite}>
                  <Ionicons name="share-social-outline" size={18} color={colors.onPrimary} />
                  <Text style={styles.primaryActionText}>Compartir</Text>
                </Pressable>
              </View>

              <Pressable style={styles.doneBtn} onPress={onClose}>
                <Text style={styles.doneBtnText}>Listo</Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.formContent}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Nombre del grupo *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ej. Jóvenes Zona Norte"
                  placeholderTextColor={colors.textSecondary}
                  value={name}
                  onChangeText={(text) => {
                    setName(text);
                    if (error) setError(null);
                  }}
                  maxLength={80}
                  editable={!submitting}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Descripción (opcional)</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  placeholder="Ej. Reunión semanal los jueves para compartir lectura bíblica"
                  placeholderTextColor={colors.textSecondary}
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  maxLength={220}
                  editable={!submitting}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Plan de lectura sugerido (opcional)</Text>
                {loadingPlans ? (
                  <ActivityIndicator size="small" color={colors.primaryText} />
                ) : (
                  <View style={styles.planChips}>
                    <Pressable
                      style={[styles.planChip, selectedPlanId === null && styles.planChipSelected]}
                      onPress={() => setSelectedPlanId(null)}
                      disabled={submitting}
                    >
                      <Text
                        style={[
                          styles.planChipText,
                          selectedPlanId === null && styles.planChipTextSelected,
                        ]}
                      >
                        Sin plan fijo (ritmo libre)
                      </Text>
                    </Pressable>
                    {plans.map((plan) => {
                      const active = selectedPlanId === plan.id;
                      return (
                        <Pressable
                          key={plan.id}
                          style={[styles.planChip, active && styles.planChipSelected]}
                          onPress={() => setSelectedPlanId(plan.id)}
                          disabled={submitting}
                        >
                          <Text
                            style={[styles.planChipText, active && styles.planChipTextSelected]}
                          >
                            {plan.title} ({plan.total_days}d)
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                style={[styles.submitBtn, submitting && styles.btnDisabled]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={colors.onPrimary} />
                ) : (
                  <Text style={styles.submitBtnText}>Crear grupo y generar código</Text>
                )}
              </Pressable>
            </ScrollView>
          )}
        </View>
      </ModalKeyboardView>
    </Modal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      maxHeight: '88%',
      paddingBottom: 24,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
    formContent: { padding: 20, gap: 16 },
    fieldGroup: { gap: 6 },
    label: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      backgroundColor: colors.background,
      color: colors.textPrimary,
      fontSize: 15,
    },
    textArea: { minHeight: 78 },
    planChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    planChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    planChipSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    planChipText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
    planChipTextSelected: { color: colors.onPrimary },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.dangerSoft,
      borderColor: colors.dangerBorder,
      borderWidth: 1,
      borderRadius: 10,
      padding: 12,
    },
    errorText: { flex: 1, fontSize: 13, color: colors.danger },
    submitBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 14,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
      marginTop: 4,
    },
    submitBtnText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
    btnDisabled: { opacity: 0.55 },
    successBody: { padding: 20, alignItems: 'center', gap: 14 },
    successIconWrap: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: colors.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    successName: { fontSize: 19, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' },
    successHint: {
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
    },
    codeBox: {
      width: '100%',
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 14,
      paddingVertical: 16,
      alignItems: 'center',
      gap: 4,
    },
    codeLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1 },
    codeValue: {
      fontSize: 28,
      fontWeight: '800',
      color: colors.primaryText,
      letterSpacing: 4,
    },
    successActions: {
      flexDirection: 'row',
      gap: 10,
      width: '100%',
    },
    secondaryActionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderWidth: 1,
      borderColor: colors.primaryText,
      borderRadius: 12,
      paddingVertical: 12,
    },
    secondaryActionText: { color: colors.primaryText, fontWeight: '700', fontSize: 14 },
    primaryActionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      borderRadius: 12,
      paddingVertical: 12,
    },
    primaryActionText: { color: colors.onPrimary, fontWeight: '700', fontSize: 14 },
    doneBtn: { paddingVertical: 10, paddingHorizontal: 24 },
    doneBtnText: { color: colors.textSecondary, fontWeight: '600', fontSize: 15 },
  });
}
