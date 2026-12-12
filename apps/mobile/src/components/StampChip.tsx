// StampChip — 시장 스탬프 (FR-070, v2.8)
// 시범 4개 시장은 상징 자리(지금은 글자 시안 — 상인회 협의 후 그림으로 교체), 나머지 시장은 '기본'
import { StyleSheet, View } from "react-native";
import { colors, fontFamily, spacing } from "@/theme";
import { AppText } from "./AppText";

export type StampMarket = "1913송정역" | "대인" | "말바우" | "양동" | "기본";

// 시장별 상징 시안 (market.symbol_name)
const SYMBOL: Record<StampMarket, string> = {
  "1913송정역": "기차표",
  대인: "부엉이",
  말바우: "말",
  양동: "통닭",
  기본: "장",
};

export function StampChip({ market }: { market: StampMarket }) {
  const isBasic = market === "기본";
  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.stamp,
          isBasic
            ? { backgroundColor: colors.status.off.bg, borderColor: colors.border.strong }
            : { backgroundColor: colors.bg.accentSubtle, borderColor: colors.bg.accent },
        ]}
      >
        {/* 상징 글자: Bold 12/16 */}
        <AppText
          variant="label12"
          color={isBasic ? colors.text.secondary : colors.text.onAccent}
          style={{ fontFamily: fontFamily.bold }}
        >
          {SYMBOL[market]}
        </AppText>
      </View>
      <AppText variant="label12">{market}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: spacing.xs },
  // 지름 64 동그라미, 2px 점선 테두리
  stamp: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
