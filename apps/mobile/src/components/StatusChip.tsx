// StatusChip — 오늘 영업 상태 칩 (store_daily_status)
// 브랜드 색과 겹치지 않는 전용 상태 색만 씀. '확인 필요'는 상인·관리자 화면 전용(여행자에게 공개 배지로 쓰지 않음)
import { StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "@/theme";
import { AppText } from "./AppText";
import { Dot } from "./Icon";

/** DB 값(daily_status)과 맞춘 상태 키 */
export type StoreStatus = "open" | "early" | "late" | "off" | "check";

export const STATUS_LABEL: Record<StoreStatus, string> = {
  open: "영업 중",
  early: "일찍 닫음",
  late: "늦게까지",
  off: "오늘 쉼",
  check: "확인 필요",
};

export function StatusChip({ status = "open" }: { status?: StoreStatus }) {
  const c = colors.status[status];
  return (
    <View style={[styles.chip, { backgroundColor: c.bg }]} accessibilityLabel={`영업 상태: ${STATUS_LABEL[status]}`}>
      <Dot color={c.fg} />
      <AppText variant="label12" color={c.fg}>
        {STATUS_LABEL[status]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.xs, //                 점과 글자 사이 4
    paddingHorizontal: spacing.md, //   좌우 12
    paddingVertical: spacing.xs, //     위아래 4
    borderRadius: radius.full,
  },
});
