// 바꾸기 후보 시트 (SC-06 바꾸기 후보, FR-032) — 화면 아래에서 올라오는 창
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, Button, StatusChip } from "@/components";
import { colors, spacing } from "@/theme";
import { formatTime, walkMin } from "./logic";
import type { CourseStop, Store } from "./types";

type Props = {
  /** 바꾸려는 방문지. 없으면 시트를 닫음 */
  target: CourseStop | null;
  candidates: Store[];
  onPick: (store: Store) => void;
  /** 마음에 드는 곳이 없을 때 → 챗봇 */
  onAskChat: () => void;
  onClose: () => void;
};

export function SwapSheet({ target, candidates, onPick, onAskChat, onClose }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.wrap}>
        {/* 어두운 바깥을 누르면 닫힘 */}
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="후보 닫기"
        />
        {target && (
          <View style={[styles.sheet, { paddingBottom: spacing.xxl + insets.bottom }]}>
            <View style={styles.handle} />
            <AppText variant="heading18" style={styles.full}>
              {target.store.name} 대신 갈 곳
            </AppText>
            {candidates.length > 0 ? (
              <>
                <AppText variant="caption13" color={colors.text.secondary} style={styles.full}>
                  {formatTime(target.arriveMin)} · 이 시간에 여는 곳 · 같은 업종·가까운 순 · 코스에 없는 곳만
                </AppText>
                <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
                  {candidates.map((s) => (
                    <View key={s.id} style={styles.card}>
                      <View style={styles.info}>
                        <View style={styles.nameRow}>
                          <AppText variant="body16Medium" style={styles.name}>
                            {s.name}
                          </AppText>
                          {s.status && <StatusChip status={s.status} />}
                        </View>
                        <AppText variant="caption13" color={colors.text.secondary}>
                          {[s.menu, `${target.store.name}에서 도보 약 ${walkMin(target.store, s)}분`].filter(Boolean).join(" · ")}
                        </AppText>
                        {s.caution && (
                          <AppText variant="caption13" color={colors.text.secondary}>
                            {s.caution}
                          </AppText>
                        )}
                        <AppText variant="caption13" color={colors.text.brand}>
                          추천 이유 · {s.reason}
                        </AppText>
                      </View>
                      <Button label="고르기" variant="secondary" onPress={() => onPick(s)} />
                    </View>
                  ))}
                </ScrollView>
                <Button label="마음에 드는 곳이 없어요 → 대화로 찾기" variant="ghost" onPress={onAskChat} />
              </>
            ) : (
              // 후보가 없을 때 (P9-06a)
              <>
                <AppText color={colors.text.secondary} style={styles.full}>
                  이 시간에 여는 다른 점포를 찾지 못했어요.
                </AppText>
                <Button label="대화로 찾기" fullWidth onPress={onAskChat} />
              </>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.bg.overlay },
  sheet: {
    maxHeight: "85%",
    alignItems: "center",
    gap: spacing.md,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.bg.canvas,
    borderTopLeftRadius: 20, //  Figma 값 20 (토큰 없음)
    borderTopRightRadius: 20,
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border.strong },
  full: { alignSelf: "stretch" },
  list: { alignSelf: "stretch", flexGrow: 0, flexShrink: 1 },
  listContent: { gap: spacing.md },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 14, // Figma 값 14 (토큰 없음)
  },
  info: { flex: 1, gap: spacing.xs },
  nameRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  name: { flexShrink: 1 },
});
