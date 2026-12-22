// CourseEditBar — 코스 결과(SC-06) 점포 카드 아래 수정 버튼 (v2.9 Should)
// 빼기 FR-031 · 바꾸기 FR-032(후보 시트) · ▲▼ 순서 FR-094. 첫 카드는 ▲, 마지막 카드는 ▼ 숨김
import { Pressable, StyleSheet, View } from "react-native";
import { colors, fontFamily } from "@/theme";
import { AppText } from "./AppText";

type Props = {
  /** 코스 안 위치: 처음이면 ▲ 없음, 끝이면 ▼ 없음, 한 곳뿐이면(only) 둘 다 없음 */
  position: "first" | "middle" | "last" | "only";
  onRemove?: () => void;
  onReplace?: () => void;
  onUp?: () => void;
  onDown?: () => void;
};

/** 작은 흰 버튼 (글자 Medium 14/24 — Figma 값, 글자 스타일 토큰 밖) */
function SmallButton({ label, onPress, square, a11y }: { label: string; onPress?: () => void; square?: boolean; a11y?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      style={({ pressed }) => [styles.btn, square && styles.square, pressed && { opacity: 0.8 }]}
    >
      <AppText color={colors.text.brand} style={styles.btnText}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function CourseEditBar({ position, onRemove, onReplace, onUp, onDown }: Props) {
  return (
    <View style={styles.bar}>
      <SmallButton label="빼기" onPress={onRemove} />
      <SmallButton label="바꾸기" onPress={onReplace} />
      <View style={styles.spacer} />
      {(position === "middle" || position === "last") && <SmallButton label="▲" onPress={onUp} square a11y="위로 올리기" />}
      {(position === "first" || position === "middle") && <SmallButton label="▼" onPress={onDown} square a11y="아래로 내리기" />}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "stretch" },
  spacer: { flex: 1 },
  btn: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.bg.surface,
  },
  square: { width: 44 },
  btnText: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 24 },
});
