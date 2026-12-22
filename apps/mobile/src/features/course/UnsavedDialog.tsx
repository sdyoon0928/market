// 저장 안 한 코스 안내창 — 새 코스를 만들거나 다른 일정을 열어서 지금 코스가 사라지기 전에 물어봄
import { Modal, StyleSheet, View } from "react-native";
import { AppText, Button } from "@/components";
import { colors, radius, spacing } from "@/theme";
import { courseTitle, useCourse } from "./CourseContext";

type Props = {
  visible: boolean;
  /** 계속하기: 저장을 마쳤거나, 저장하지 않기로 했을 때 실행 */
  onContinue: () => void;
  onCancel: () => void;
};

export function UnsavedDialog({ visible, onContinue, onCancel }: Props) {
  const { trip, saveCourse } = useCourse();
  if (!trip) return null;
  const names = trip.unsaved.map((slot) => courseTitle(trip, slot)).join(", ");
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.box} accessibilityRole="alert">
          <AppText variant="heading18">저장하지 않은 코스가 있어요</AppText>
          <AppText color={colors.text.secondary}>{names}를 저장하지 않고 넘어가면 사라져요. 먼저 저장할까요?</AppText>
          <View style={styles.buttons}>
            <Button
              label="저장하고 계속하기"
              fullWidth
              onPress={() => {
                saveCourse(trip.unsaved);
                onContinue();
              }}
            />
            <Button label="저장 안 하고 계속하기" variant="secondary" fullWidth onPress={onContinue} />
            <Button label="취소" variant="ghost" fullWidth onPress={onCancel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", padding: spacing.xxl, backgroundColor: colors.bg.overlay },
  box: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 342, // 390 화면에서 좌우 24씩 뺀 폭
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: colors.bg.surface,
    borderRadius: radius.lg,
  },
  buttons: { gap: spacing.sm, marginTop: spacing.xs },
});
