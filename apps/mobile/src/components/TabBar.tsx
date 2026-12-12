// TabBar — 여행자 하단 5탭 (SC-00): 일정표 SC-10 · 챗봇 SC-05 · 시장 SC-12 · QR 인증 SC-08 · 마이 SC-16
// TabItem: 켜진 탭 = 쪽빛·굵게, 꺼진 탭 = 보조 글자 색
import { Pressable, StyleSheet, View } from "react-native";
import { colors, fontFamily, spacing } from "@/theme";
import { AppText } from "./AppText";
import { Icon } from "./Icon";
import type { IconName } from "./iconXml";

export type TravelerTab = "schedule" | "chat" | "market" | "qr" | "my";

export const TRAVELER_TABS: { key: TravelerTab; label: string; icon: IconName }[] = [
  { key: "schedule", label: "일정표", icon: "calendar" },
  { key: "chat", label: "챗봇", icon: "chat" },
  { key: "market", label: "시장", icon: "store" },
  { key: "qr", label: "QR 인증", icon: "qr" },
  { key: "my", label: "마이", icon: "user" },
];

type ItemProps = { label: string; icon: IconName; active: boolean; onPress?: () => void };

/** 탭 한 칸 (72×56) */
export function TabItem({ label, icon, active, onPress }: ItemProps) {
  const color = active ? colors.text.brand : colors.text.secondary;
  return (
    <Pressable
      onPress={onPress}
      style={styles.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
    >
      <Icon name={icon} color={color} />
      {/* 켜진 탭만 굵게 (Figma: Bold 12/16) */}
      <AppText variant="label12" color={color} style={active && { fontFamily: fontFamily.bold }}>
        {label}
      </AppText>
    </Pressable>
  );
}

type Props = { active: TravelerTab; onChange?: (tab: TravelerTab) => void };

export function TabBar({ active, onChange }: Props) {
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {TRAVELER_TABS.map((t) => (
        <TabItem key={t.key} label={t.label} icon={t.icon} active={t.key === active} onPress={() => onChange?.(t.key)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
    paddingBottom: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.bg.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border.default,
  },
  item: { width: 72, height: 56, alignItems: "center", justifyContent: "center", gap: spacing.xs },
});
