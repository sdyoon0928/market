// 글자 스타일 9개 — Figma Text Style과 같은 이름·값 (글꼴 Noto Sans KR)
// 여행자 화면은 Body 16 기준, 상인 화면은 Merchant 20~22 기준(60대 상인 가독성)
import { Platform, type TextStyle } from "react-native";

// @expo-google-fonts/noto-sans-kr 가 등록하는 글꼴 이름 (굵기마다 따로)
export const fontFamily = {
  regular: "NotoSansKR_400Regular",
  medium: "NotoSansKR_500Medium",
  bold: "NotoSansKR_700Bold",
} as const;

// 안드로이드는 글꼴 위아래 여백이 더 붙어서 줄 높이가 Figma보다 커짐 → 끔
const base: TextStyle = Platform.OS === "android" ? { includeFontPadding: false } : {};

// 굵기는 fontWeight 대신 굵기별 글꼴(fontFamily)로 지정합니다.
// (커스텀 글꼴에 fontWeight를 같이 주면 안드로이드에서 가짜 굵게 처리될 수 있음)
export const textStyles = {
  display28: { ...base, fontFamily: fontFamily.bold, fontSize: 28, lineHeight: 36 }, //       Display/28 Bold
  title22: { ...base, fontFamily: fontFamily.bold, fontSize: 22, lineHeight: 30 }, //         Title/22 Bold
  heading18: { ...base, fontFamily: fontFamily.bold, fontSize: 18, lineHeight: 26 }, //       Heading/18 Bold
  body16: { ...base, fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 24 }, //       Body/16 Regular
  body16Medium: { ...base, fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 24 }, //  Body/16 Medium
  caption13: { ...base, fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18 }, //    Caption/13 Regular
  label12: { ...base, fontFamily: fontFamily.medium, fontSize: 12, lineHeight: 16 }, //       Label/12 Medium
  merchant22: { ...base, fontFamily: fontFamily.bold, fontSize: 22, lineHeight: 30 }, //      Merchant/22 Bold (상인)
  merchant20: { ...base, fontFamily: fontFamily.medium, fontSize: 20, lineHeight: 28 }, //    Merchant/20 Medium (상인)
} satisfies Record<string, TextStyle>;

export type TextStyleName = keyof typeof textStyles;

// 휴대폰 '글자 크기 크게' 설정 대응: 상인 화면은 이미 글자가 커서 1.3배까지만 키움 (버튼 넘침 방지)
export const MERCHANT_MAX_FONT_SCALE = 1.3;
