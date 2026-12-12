// 아이콘 — Figma 원본 SVG(iconXml.ts)를 그대로 그리고 색만 바꿈
import { SvgXml } from "react-native-svg";
import { colors } from "@/theme";
import { ICON_XML, type IconName } from "./iconXml";

type Props = {
  name: IconName;
  /** 선 색 (기본: 꺼진 탭 색) */
  color?: string;
  /** 크기 (Figma 아이콘은 24×24) */
  size?: number;
};

export function Icon({ name, color = colors.text.secondary, size = 24 }: Props) {
  return <SvgXml xml={ICON_XML[name].replaceAll("__COLOR__", color)} width={size} height={size} />;
}

/** StatusChip 안의 6px 점 — Figma dot SVG */
export function Dot({ color, size = 6 }: { color: string; size?: number }) {
  return <SvgXml xml={ICON_XML.dot.replaceAll("__COLOR__", color)} width={size} height={size} />;
}
