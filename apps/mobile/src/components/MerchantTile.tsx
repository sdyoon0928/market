// MerchantTile — 상인 빠른 화면(SC-28) 큰 버튼 4개: 평소대로 · 일찍 닫음 · 늦게까지 · 오늘 쉼
// 60대 상인 기준 글자 22, 칸 171×120 (2열 배치). 누르면 오늘 영업 상태(store_daily_status) 저장
import { Pressable, StyleSheet } from "react-native";
import { colors, radius, spacing, MERCHANT_MAX_FONT_SCALE } from "@/theme";
import { AppText } from "./AppText";

/** DB 값과 맞춘 키: NORMAL · EARLY_CLOSE · LATE_OPEN · DAY_OFF */
export type MerchantStatus = "normal" | "early" | "late" | "off";

const TILE: Record<MerchantStatus, { title: string; sub: string; color: { bg: string; fg: string } }> = {
  normal: { title: "평소대로", sub: "평소 시간에 열어요", color: colors.status.open },
  early: { title: "일찍 닫음", sub: "오늘 일찍 닫아요", color: colors.status.early },
  late: { title: "늦게까지", sub: "오늘 늦게까지 해요", color: colors.status.late },
  off: { title: "오늘 쉼", sub: "오늘은 쉬어요", color: colors.status.off },
};

type Props = { status: MerchantStatus; onPress?: () => void };

export function MerchantTile({ status, onPress }: Props) {
  const t = TILE[status];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t.title}, ${t.sub}`}
      style={({ pressed }) => [
        styles.tile,
        { backgroundColor: t.color.bg, borderColor: t.color.fg },
        pressed && { opacity: 0.85 },
      ]}
    >
      <AppText variant="merchant22" color={t.color.fg} maxFontSizeMultiplier={MERCHANT_MAX_FONT_SCALE}>
        {t.title}
      </AppText>
      <AppText variant="label12" color={t.color.fg} maxFontSizeMultiplier={MERCHANT_MAX_FONT_SCALE}>
        {t.sub}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 2열 배치에서 칸이 반씩 차지하도록 flex: 1 (Figma 폭 171 = (356 - 사이 12) / 2 근처)
  tile: {
    flex: 1,
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    borderWidth: 2,
    borderRadius: radius.lg,
  },
});
