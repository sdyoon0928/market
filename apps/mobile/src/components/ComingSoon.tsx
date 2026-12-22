// ComingSoon — 아직 만들지 않은 화면의 자리 표시. 실제 화면을 만들면 이 부품을 지우고 바꿉니다.
import { StyleSheet, View } from "react-native";
import { colors, spacing, MERCHANT_MAX_FONT_SCALE } from "@/theme";
import { AppText } from "./AppText";

type Props = {
  /** Figma 화면 번호 — 예: SC-12 */
  code: string;
  /** 큰 글씨 제목 (기본: 준비 중) */
  title?: string;
  /** 이 화면에 들어갈 내용 */
  description: string;
  /** 상인 화면이면 큰 글씨 */
  large?: boolean;
};

export function ComingSoon({ code, title = "준비 중인 화면이에요", description, large }: Props) {
  const scale = large ? MERCHANT_MAX_FONT_SCALE : undefined;
  return (
    <View style={styles.box}>
      <AppText variant="label12" color={colors.text.secondary}>
        {code}
      </AppText>
      <AppText variant={large ? "merchant22" : "heading18"} maxFontSizeMultiplier={scale}>
        {title}
      </AppText>
      <AppText
        variant={large ? "merchant20" : "body16"}
        color={colors.text.secondary}
        maxFontSizeMultiplier={scale}
        style={styles.center}
      >
        {description}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm, padding: spacing.xxl },
  center: { textAlign: "center" },
});
