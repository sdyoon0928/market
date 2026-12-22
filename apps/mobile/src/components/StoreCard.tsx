// StoreCard — 점포 카드 (코스 결과 SC-06 · 시장 상세 SC-23 · 미니 홈 SC-22 요약)
// place + store_daily_status 컬럼과 대응: 이름, 대표 메뉴·가격·결제수단, 영업시간·위치
import { Pressable, StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "@/theme";
import { AppText } from "./AppText";
import { Badge, type BadgeType } from "./Badge";
import { StatusChip, type StoreStatus } from "./StatusChip";

type Props = {
  name: string;
  /** 상인이 입력한 그날 영업 상태. 없으면 칩을 숨김 (여행자 화면에는 'check' 를 넘기지 않음) */
  status?: StoreStatus;
  badges?: BadgeType[];
  /** 예: 대표 메뉴 모둠전 · 1만 원 · 카드·온누리 */
  menu?: string;
  /** 예: 평소 07:00–19:00 · 대인시장 2동 */
  hours?: string;
  /** 아직 확인하지 못한 정보 안내 */
  caution?: string;
  /** 넘기면 카드를 누를 수 있고 아래에 '가게 자세히 보기'가 보임 */
  onPress?: () => void;
};

export function StoreCard({ name, status, badges = [], menu, hours, caution, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
    >
      {/* 이름 + 영업 상태 */}
      <View style={styles.titleRow}>
        <AppText variant="heading18" numberOfLines={1} style={styles.name}>
          {name}
        </AppText>
        {status && <StatusChip status={status} />}
      </View>
      {/* 배지 줄 (장날·방문 인증 등) */}
      {badges.length > 0 && (
        <View style={styles.badges}>
          {badges.map((b) => (
            <Badge key={b} type={b} />
          ))}
        </View>
      )}
      {menu ? <AppText variant="body16Medium">{menu}</AppText> : null}
      {hours ? (
        <AppText variant="caption13" color={colors.text.secondary}>
          {hours}
        </AppText>
      ) : null}
      {caution ? (
        <AppText variant="caption13" color={colors.status.early.fg}>
          {caution}
        </AppText>
      ) : null}
      {onPress ? (
        <AppText variant="caption13" color={colors.text.brand}>
          가게 자세히 보기 ›
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: "stretch",
    gap: spacing.sm, //       줄 사이 8
    padding: spacing.lg, //   안쪽 16
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radius.lg,
  },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  name: { flexShrink: 1 },
  badges: { flexDirection: "row", gap: 6 }, // Figma 값 6 (토큰 없음)
});
