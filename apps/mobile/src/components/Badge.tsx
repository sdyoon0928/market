// Badge — 정보 배지: 장날(FR-066) · 택배 가능(FR-092, Could) · 축제(FR-089, Could) · 방문 인증(QR) · Could 표시
import { StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "@/theme";
import { AppText } from "./AppText";

export type BadgeType = "장날" | "택배 가능" | "축제" | "방문 인증" | "Could";

// 배지 종류별 배경·글자 색 (Figma 값 그대로)
const look: Record<BadgeType, { bg: string; fg: string }> = {
  장날: { bg: colors.bg.accent, fg: colors.text.onAccent },
  "택배 가능": { bg: colors.bg.brandSubtle, fg: colors.text.brand },
  축제: { bg: colors.bg.accentSubtle, fg: colors.text.onAccent },
  "방문 인증": { bg: colors.status.open.bg, fg: colors.status.open.fg },
  Could: { bg: colors.could.bg, fg: colors.could.fg },
};

export function Badge({ type }: { type: BadgeType }) {
  const l = look[type];
  return (
    <View style={[styles.badge, { backgroundColor: l.bg }]}>
      <AppText variant="label12" color={l.fg}>
        {type}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm, // 좌우 8
    paddingVertical: 3, //            Figma 값 3 (토큰 없음)
    borderRadius: radius.sm, //       모서리 6
  },
});
