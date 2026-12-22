// SC-06 코스 결과 (오전·오후·저녁) — 점포 순서·추천 이유를 보여 주고 버튼으로 바로 고침
// FR-027·035·036·037·079 + 빼기 031 · 바꾸기 032 · 재계산 033 · 순서 094 · 오전 코스 095(Should)
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, Button, CourseEditBar, Screen, StoreCard } from "@/components";
import { courseTitle, useCourse, type ChatIntent } from "@/features/course/CourseContext";
import { buildStops, findCandidates, formatDate, formatTime, josa, moveStore } from "@/features/course/logic";
import { SwapSheet } from "@/features/course/SwapSheet";
import { SLOT_INFO, SLOT_ORDER, type CourseSlot, type Store } from "@/features/course/types";
import { colors, radius, spacing } from "@/theme";

/** 주소의 slot 값이 올바른 시간대인지 확인 (이상하면 저녁) */
const toSlot = (value?: string): CourseSlot => SLOT_ORDER.find((s) => s === value) ?? "evening";

export default function CourseScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ slot?: string }>();
  const { trip, updateCourse, saveCourse, setChatIntent } = useCourse();

  const [slot, setSlot] = useState<CourseSlot>(toSlot(params.slot));
  const [notice, setNotice] = useState<string | null>(null); // '바뀐 내용' 한 줄 (P9-12)
  const [swapIndex, setSwapIndex] = useState<number | null>(null); // 바꾸는 중인 점포 순번

  // 챗봇으로 돌아가기. 넘어가는 이유가 있으면 함께 알려 줌
  const goChat = (intent?: ChatIntent) => {
    setSwapIndex(null);
    if (intent) setChatIntent(intent);
    router.dismissTo("/chat");
  };

  // 주소로 바로 들어왔거나 새로고침해서 코스가 없는 경우
  if (!trip) {
    return (
      <Screen title="코스" onBack={() => goChat()}>
        <View style={styles.empty}>
          <AppText variant="heading18">아직 만든 코스가 없어요</AppText>
          <Button label="챗봇에서 코스 만들기" onPress={() => goChat()} />
        </View>
      </Screen>
    );
  }

  const { hub } = trip.conditions;
  const stores = trip.courses[slot];
  const { market, startMin, baseDate, pool } = trip.slots[slot];
  const stops = buildStops(startMin, stores);

  // 이동 시간은 Figma에 있는 송정역 → 대인시장만 표시 (나머지는 지도 API 연결 후)
  const travelTime = hub === "광주송정역" && market?.name === "대인시장" ? " (지하철 약 20분)" : "";
  const swapTarget = swapIndex === null ? null : stops[swapIndex];

  // 고친 코스를 저장하고, 무엇이 바뀌었는지 한 줄로 알림
  const apply = (next: Store[], message: string) => {
    updateCourse(slot, next);
    setNotice(message);
  };

  const remove = (index: number) => {
    // 한 곳만 남았으면 빼지 않고 다시 만들기 안내 (P9-03a)
    if (stores.length < 2) {
      setNotice("한 곳만 남아서 뺄 수 없어요. 챗봇에서 코스를 다시 만들어 보세요.");
      return;
    }
    apply(
      stores.filter((_, i) => i !== index),
      `${josa(stores[index].name, "을/를")} 뺐어요. 도착 시각을 다시 계산했어요.`,
    );
  };

  const move = (index: number, step: -1 | 1) =>
    apply(
      moveStore(stores, index, step),
      `${josa(stores[index].name, "을/를")} ${step === -1 ? "앞으로" : "뒤로"} 옮겼어요. 도착 시각을 다시 계산했어요.`,
    );

  const swap = (picked: Store) => {
    if (swapIndex === null) return;
    const before = stores[swapIndex].name;
    apply(
      stores.map((s, i) => (i === swapIndex ? picked : s)),
      `${before} → ${josa(picked.name, "으로/로")} 바꿨어요`,
    );
    setSwapIndex(null);
  };

  return (
    <Screen title={courseTitle(trip, slot)} onBack={() => (router.canGoBack() ? router.back() : goChat())}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {/* 오전·오후·저녁 전환 */}
        <View style={styles.segment} accessibilityRole="tablist">
          {SLOT_ORDER.map((s) => {
            const on = s === slot;
            return (
              <Pressable
                key={s}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[styles.segmentItem, on && { backgroundColor: colors.bg.brand }]}
                onPress={() => {
                  setSlot(s);
                  setNotice(null);
                }}
              >
                <AppText
                  variant="body16Medium"
                  color={on ? colors.text.onBrand : colors.text.secondary}
                  numberOfLines={1}
                  adjustsFontSizeToFit // 좁은 휴대폰에서 잘리지 않게 글자를 조금 줄임
                >
                  {SLOT_INFO[s].tab}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <AppText variant="caption13" color={colors.text.secondary}>
          {formatDate(trip.travelDate)}
          {market ? ` · ${hub} → ${market.name}${travelTime}` : ` · ${hub} 도착`}
          {baseDate ? ` · 기준일 ${baseDate.replaceAll("-", ".")} · 출처 공공데이터·직접 조사` : ""}
        </AppText>

        {/* 이 시간대에 여는 점포를 못 찾은 경우 */}
        {stops.length === 0 && (
          <View style={styles.none}>
            <AppText variant="body16Medium">
              {market ? `${market.name}에는 ` : ""}이 시간대에 여는 점포 정보가 없어요
            </AppText>
            <AppText variant="caption13" color={colors.text.secondary}>
              위에서 다른 시간대를 보거나, 챗봇에서 다른 시장을 말해 보세요.
            </AppText>
          </View>
        )}

        {/* 바뀐 내용 한 줄 */}
        {notice && (
          <View style={styles.notice} accessibilityLiveRegion="polite">
            <AppText variant="caption13" color={colors.text.brand}>
              {notice}
            </AppText>
          </View>
        )}

        {/* 방문 순서대로 점포 카드 */}
        {stops.map(({ store, arriveMin, closedOnArrival, notOpenYet }, i) => (
          <View key={store.id} style={styles.stop}>
            <View style={styles.arrive}>
              <View style={styles.order}>
                <AppText variant="label12" color={colors.text.onBrand}>
                  {i + 1}
                </AppText>
              </View>
              <AppText variant="body16Medium">{formatTime(arriveMin)} 도착</AppText>
            </View>
            <StoreCard
              name={store.name}
              status={store.status}
              badges={store.badges}
              menu={store.menu}
              hours={store.hours}
              caution={store.caution}
              onPress={() => router.push({ pathname: "/store/[id]", params: { id: store.id } })}
            />
            {/* 순서 때문에 마감 뒤나 문 열기 전에 도착하면 경고 (P9-11a) */}
            {closedOnArrival && (
              <View style={styles.warning} accessibilityRole="alert">
                <AppText variant="caption13" color={colors.status.early.fg}>
                  이 순서면 {josa(store.name, "이/가")} 닫혀요 ({formatTime(store.closeMin)} 마감)
                </AppText>
              </View>
            )}
            {notOpenYet && (
              <View style={styles.warning} accessibilityRole="alert">
                <AppText variant="caption13" color={colors.status.early.fg}>
                  이 순서면 {josa(store.name, "이/가")} 아직 안 열어요 ({formatTime(store.openMin)} 시작)
                </AppText>
              </View>
            )}
            <AppText variant="caption13" color={colors.text.brand}>
              추천 이유 · {store.reason}
            </AppText>
            <CourseEditBar
              position={stops.length === 1 ? "only" : i === 0 ? "first" : i === stops.length - 1 ? "last" : "middle"}
              onRemove={() => remove(i)}
              onReplace={() => setSwapIndex(i)}
              onUp={() => move(i, -1)}
              onDown={() => move(i, 1)}
            />
          </View>
        ))}

        <Button label="+ 장소 추가 (챗봇으로)" variant="ghost" style={styles.add} onPress={() => goChat("add")} />
      </ScrollView>

      {/* 아래 고정 버튼 */}
      <View style={[styles.footer, { paddingBottom: spacing.xl + insets.bottom }]}>
        <Button label="대화로 수정" variant="secondary" style={styles.footerButton} onPress={() => goChat("edit")} />
        <Button
          label="일정에 저장"
          disabled={stops.length === 0}
          style={styles.footerButton}
          onPress={() => {
            saveCourse([slot]);
            router.dismissTo("/schedule");
          }}
        />
      </View>

      <SwapSheet
        target={swapTarget}
        candidates={swapTarget ? findCandidates(pool, stores, swapTarget) : []}
        onPick={swap}
        onAskChat={() => goChat("find")}
        onClose={() => setSwapIndex(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg, padding: spacing.xxl },
  segment: {
    flexDirection: "row",
    gap: spacing.xs,
    padding: spacing.xs,
    backgroundColor: colors.bg.surface,
    borderRadius: radius.md,
  },
  segmentItem: { flex: 1, alignItems: "center", paddingVertical: spacing.sm, borderRadius: 8 },
  notice: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bg.brandSubtle,
    borderRadius: radius.md,
  },
  warning: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.status.early.bg,
    borderRadius: radius.md,
  },
  stop: { gap: 6 }, // Figma 값 6 (토큰 없음)
  arrive: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  order: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg.brand,
    borderRadius: 12,
  },
  none: { gap: spacing.xs, padding: spacing.lg, backgroundColor: colors.bg.surface, borderRadius: radius.lg },
  add: { alignSelf: "flex-start" },
  footer: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.bg.surface,
  },
  footerButton: { flex: 1 },
});
