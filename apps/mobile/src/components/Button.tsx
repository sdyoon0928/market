// Button — Figma 'Button' (Style 4종 × Size 2종)
// Primary = 한 화면에 1개(쪽빛) · Accent = 장날·혜택 강조(등불 노랑) · Secondary/Ghost = 보조
// Size L = 상인 화면용 (60대 상인 기준 높이 64, 글자 22)
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius, spacing, MERCHANT_MAX_FONT_SCALE } from "@/theme";
import { AppText } from "./AppText";

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost";
export type ButtonSize = "M" | "L";

type Props = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** M = 여행자 화면, L = 상인 화면 */
  size?: ButtonSize;
  disabled?: boolean;
  /** 가로를 꽉 채울지 (화면 아래 큰 버튼) */
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

// 스타일별 배경·테두리·글자 색
const look: Record<ButtonVariant, { bg?: string; border?: string; text: string }> = {
  primary: { bg: colors.bg.brand, text: colors.text.onBrand },
  accent: { bg: colors.bg.accent, text: colors.text.onAccent },
  secondary: { bg: colors.bg.surface, border: colors.border.brand, text: colors.text.brand },
  ghost: { text: colors.text.brand },
};

export function Button({ label, onPress, variant = "primary", size = "M", disabled, fullWidth, style }: Props) {
  const l = look[variant];
  const isL = size === "L";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        isL ? styles.sizeL : styles.sizeM,
        l.bg ? { backgroundColor: l.bg } : null,
        l.border ? { borderWidth: 1.5, borderColor: l.border } : null,
        fullWidth && styles.fullWidth,
        pressed && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <AppText
        variant={isL ? "merchant22" : "body16Medium"}
        color={l.text}
        numberOfLines={1}
        maxFontSizeMultiplier={isL ? MERCHANT_MAX_FONT_SCALE : undefined}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: "center", justifyContent: "center", paddingVertical: spacing.md },
  sizeM: { minHeight: 48, paddingHorizontal: spacing.lg, borderRadius: radius.md }, // 48 · 좌우 16 · 모서리 10
  sizeL: { minHeight: 64, paddingHorizontal: spacing.xl, borderRadius: radius.lg }, // 64 · 좌우 20 · 모서리 16
  fullWidth: { alignSelf: "stretch" },
  pressed: { opacity: 0.85 }, // 누르는 동안 살짝 흐리게 (Figma에 눌림 상태 없음)
  disabled: { opacity: 0.4 },
});
