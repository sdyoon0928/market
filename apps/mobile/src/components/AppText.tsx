// 글자 기본 부품 — Figma 글자 스타일 이름으로 고르고, 색은 토큰으로만 지정
import { Text, type TextProps } from "react-native";
import { colors, textStyles, type TextStyleName } from "@/theme";

type Props = TextProps & {
  /** Figma 글자 스타일 (기본: body16) */
  variant?: TextStyleName;
  /** 글자 색 (기본: 본문 색) */
  color?: string;
};

export function AppText({ variant = "body16", color = colors.text.primary, style, ...rest }: Props) {
  return <Text {...rest} style={[textStyles[variant], { color }, style]} />;
}
