// SC-08 인증 완료 — 받은 코인과 시장 스탬프 진행을 보여 줌 (FR-042·070·093)
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getLastVisit, type VisitResult } from "@/api/visits";
import { AppText, Button, Screen, StampChip, type StampMarket } from "@/components";
import { colors, radius, spacing } from "@/theme";

/** 시장 이름 → 스탬프 그림. 대표 시장 4곳이 아니면 기본 그림 */
const STAMP: Record<string, StampMarket> = {
  "1913송정역시장": "1913송정역",
  대인시장: "대인",
  말바우시장: "말바우",
  양동시장: "양동",
};

/** 스탬프 아래 설명 한 줄 */
function stampText({ visited, need, earned_now }: NonNullable<VisitResult["stamp"]>): string {
  if (earned_now) return "시장 스탬프를 받았어요! 4개 시장을 모두 모으면 완주 배지를 드려요.";
  if (visited >= need) return "오늘 이 시장 스탬프는 이미 받았어요.";
  return `오늘 ${need - visited}곳 더 인증하면 스탬프 + 200코인 · 4개 시장 모으면 완주 배지`;
}

const TITLE: Record<VisitResult["result"], string> = {
  VERIFIED: "방문 인증!",
  ALREADY: "오늘 이미 인증했어요",
  OWN_STORE: "내 가게 QR이에요",
};

export default function VisitDoneScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const visit = getLastVisit();
  const goQr = () => router.dismissTo("/qr");

  // 새로고침하거나 주소로 바로 들어온 경우
  if (!visit) {
    return (
      <Screen title="방문 인증" onBack={goQr}>
        <View style={styles.empty}>
          <AppText variant="heading18">방금 인증한 기록이 없어요</AppText>
          <Button label="QR 찍으러 가기" onPress={goQr} />
        </View>
      </Screen>
    );
  }

  const verified = visit.result === "VERIFIED";
  const { stamp } = visit;

  return (
    <Screen title={verified ? "방문 인증 완료" : "방문 인증"} onBack={goQr}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.body}>
        <View style={[styles.mark, !verified && { backgroundColor: colors.status.off.bg }]}>
          <AppText variant="display28" color={verified ? colors.status.open.fg : colors.status.off.fg}>
            {verified ? "✓" : "!"}
          </AppText>
        </View>
        <AppText variant="title22" style={styles.centerText}>
          {visit.place_name}
          {verified ? " " : "\n"}
          {TITLE[visit.result]}
        </AppText>
        {verified ? (
          <AppText variant="display28" color={colors.text.brand}>
            +{visit.coins} 코인
          </AppText>
        ) : (
          <AppText color={colors.text.secondary} style={styles.centerText}>
            {visit.result === "ALREADY"
              ? "코인은 같은 점포에서 하루 한 번만 받을 수 있어요. 내일 다시 만나요!"
              : "사장님이 직접 찍은 QR은 방문으로 세지 않아요."}
          </AppText>
        )}
        <AppText variant="caption13" color={colors.text.secondary}>
          {visit.stamp_coins > 0 ? `방문 ${visit.visit_coins} + 스탬프 ${visit.stamp_coins} · ` : ""}
          지금까지 모은 코인 {visit.balance.toLocaleString("ko-KR")}개
        </AppText>

        {/* 시장 스탬프 진행 */}
        {stamp && (
          <View style={styles.card}>
            <StampChip market={STAMP[stamp.market_name] ?? "기본"} />
            <View style={styles.progress}>
              <AppText variant="body16Medium">
                {stamp.market_name} 스탬프 {stamp.visited} / {stamp.need}곳
              </AppText>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${(stamp.visited / stamp.need) * 100}%` }]} />
              </View>
              <AppText variant="caption13" color={colors.text.secondary}>
                {stampText(stamp)}
              </AppText>
            </View>
          </View>
        )}

        {/* 완주 배지 (FR-093) */}
        {visit.badge_earned && (
          <View style={styles.badge}>
            <AppText variant="body16Medium" color={colors.text.onAccent}>
              4개 시장 완주!
            </AppText>
            <AppText variant="caption13" color={colors.text.onAccent}>
              대표 시장 4곳의 스탬프를 모두 모아 완주 배지를 받았어요.
            </AppText>
          </View>
        )}

        <Button label="다른 QR 찍기" variant="ghost" onPress={goQr} />
      </ScrollView>

      {/* 아래 고정 버튼 — 코인 지갑(SC-27)을 만들면 왼쪽을 Figma처럼 [코인 지갑]으로 바꿈 */}
      <View style={[styles.footer, { paddingBottom: spacing.xl + insets.bottom }]}>
        <Button
          label="가게 정보 보기"
          variant="secondary"
          style={styles.fill}
          onPress={() => router.push({ pathname: "/store/[id]", params: { id: visit.place_id } })}
        />
        {/* 이미 인증한 점포도 아직 안 썼으면 리뷰를 쓸 수 있음. 상인 본인 가게는 뺌 */}
        {visit.result !== "OWN_STORE" && (
          <Button
            label="인증 리뷰 쓰기"
            style={styles.fill}
            onPress={() => router.push({ pathname: "/review/[id]", params: { id: visit.place_id } })}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centerText: { textAlign: "center" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg, padding: spacing.xxl },
  body: { alignItems: "center", gap: 14, paddingTop: 28, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  mark: {
    width: 72, // Figma 값 72
    height: 72,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.status.open.bg,
    borderRadius: 36,
  },
  card: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    backgroundColor: colors.bg.surface,
    borderRadius: radius.lg,
  },
  progress: { flex: 1, gap: 6 },
  bar: { height: 8, overflow: "hidden", backgroundColor: colors.border.default, borderRadius: 4 },
  barFill: { height: 8, backgroundColor: colors.bg.accent, borderRadius: 4 },
  badge: {
    alignSelf: "stretch",
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    backgroundColor: colors.bg.accentSubtle,
    borderRadius: radius.lg,
  },
  footer: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.bg.surface,
  },
});
