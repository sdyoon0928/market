// AppHeader — 화면 상단 제목줄 (390×56). onBack 이 있으면 뒤로 가기(상세 화면), 없으면 탭 첫 화면
import { Pressable, StyleSheet, View } from "react-native";
import { colors, spacing } from "@/theme";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

type Props = {
  title: string;
  /** 뒤로 가기 동작. 넘기면 < 아이콘이 보임 */
  onBack?: () => void;
};

export function AppHeader({ title, onBack }: Props) {
  return (
    <View style={styles.bar} accessibilityRole="header">
      {onBack && (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="뒤로 가기" hitSlop={12}>
          <Icon name="back" color={colors.text.primary} />
        </Pressable>
      )}
      <AppText variant="heading18" numberOfLines={1} style={styles.title}>
        {title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm, //               아이콘과 제목 사이 8
    paddingHorizontal: spacing.lg, // 좌우 16
    backgroundColor: colors.bg.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.default,
  },
  title: { flexShrink: 1 },
});
