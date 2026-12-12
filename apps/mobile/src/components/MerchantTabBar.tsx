// MerchantTabBar — 상인 화면 하단 4탭 (SC-13 홈 · SC-09 리뷰·개선 · SC-29 쿠폰 · SC-17 마이)
// 60대 상인 기준 글자 16 Medium, 높이 72. 켜진 탭은 옅은 쪽빛 배경 + 쪽빛 글자
import { Pressable, StyleSheet, View } from "react-native";
import { colors, spacing, MERCHANT_MAX_FONT_SCALE } from "@/theme";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import type { IconName } from "./iconXml";

export type MerchantTab = "home" | "review" | "coupon" | "my";

export const MERCHANT_TABS: { key: MerchantTab; label: string; icon: IconName }[] = [
  { key: "home", label: "홈", icon: "store" },
  { key: "review", label: "리뷰·개선", icon: "chat" },
  { key: "coupon", label: "쿠폰", icon: "qr" },
  { key: "my", label: "마이", icon: "user" },
];

type Props = { active: MerchantTab; onChange?: (tab: MerchantTab) => void };

export function MerchantTabBar({ active, onChange }: Props) {
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {MERCHANT_TABS.map((t) => {
        const on = t.key === active;
        return (
          <Pressable
            key={t.key}
            onPress={() => onChange?.(t.key)}
            style={[styles.tab, on && styles.tabOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.label}
          >
            {/* Figma: 상인 탭 아이콘은 켜짐·꺼짐 모두 보조 색, 켜짐은 배경·글자로 구분 */}
            <Icon name={t.icon} color={colors.text.secondary} />
            <AppText
              variant="body16Medium"
              color={on ? colors.text.brand : colors.text.secondary}
              maxFontSizeMultiplier={MERCHANT_MAX_FONT_SCALE}
            >
              {t.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 72,
    flexDirection: "row",
    backgroundColor: colors.bg.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.xs, paddingVertical: 10 },
  tabOn: { backgroundColor: colors.bg.brandSubtle },
});
