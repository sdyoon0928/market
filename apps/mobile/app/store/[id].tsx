// SC-22 점포 미니 홈 — 점포 카드를 누르면 열리는 가게 상세 (FR-041·049·065·080)
// 화면 메모 규칙: 정보가 없는 칸은 "정보 없음", 상인 입력이 없으면 "평소 영업시간 기준"
import { useCallback, useState } from "react";
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError } from "@/api/client";
import { getPlace, type PlaceDetail } from "@/api/places";
import { AppText, Badge, Button, Screen, StatusChip } from "@/components";
import { formatTime } from "@/features/course/logic";
import { DAILY_STATUS, hoursText, menuTexts, uncheckedText } from "@/features/store/format";
import { colors, radius, spacing } from "@/theme";

/** 화면 상태: 불러오는 중 · 다 불러옴 · 없는 점포 · 서버 연결 실패 */
type Load = { state: "loading" | "missing" | "failed" } | { state: "ready"; place: PlaceDetail };

/** 시각 글자 → "11:42" (휴대폰 시간대 기준) */
function clock(iso: string): string {
  const d = new Date(iso);
  return formatTime(d.getHours() * 60 + d.getMinutes());
}

/** 소식이 끝나는 날 → "오늘까지" 또는 "12월 25일까지" */
function untilText(iso: string): string {
  const end = new Date(new Date(iso).getTime() - 1); // 자정에 끝나면 전날까지로 보여 줌
  return end.toDateString() === new Date().toDateString()
    ? "오늘까지"
    : `${end.getMonth() + 1}월 ${end.getDate()}일까지`;
}

/** 이름 아래 한 줄: 오늘 영업 안내 */
function todayText(p: PlaceDetail): string {
  if (p.today) {
    const until = p.today.close_min !== null ? ` · ${formatTime(p.today.close_min)}까지` : "";
    return `오늘 상인 확인${until} (${clock(p.today.updated_at)} 입력)`;
  }
  if (p.closed_today) return "오늘은 정기 휴무일이에요";
  return p.open_min !== null ? "평소 영업시간 기준이에요 (오늘 상인 입력 없음)" : "영업시간을 아직 확인하지 못했어요";
}

export default function StoreScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, posted } = useLocalSearchParams<{ id: string; posted?: string }>();
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [message, setMessage] = useState<string | null>(null); // 아래 버튼 위에 뜨는 안내

  const fetchPlace = useCallback(async () => {
    // 이미 보여 주던 내용이 있으면 그대로 두고 조용히 새로 고침
    setLoad((now) => (now.state === "ready" ? now : { state: "loading" }));
    try {
      setLoad({ state: "ready", place: await getPlace(id) });
    } catch (e) {
      // 404 없는 점포 · 422 주소가 잘못됨 → 다시 시도해도 같으므로 따로 안내
      const missing = e instanceof ApiError && (e.status === 404 || e.status === 422);
      setLoad((now) => (now.state === "ready" && !missing ? now : { state: missing ? "missing" : "failed" }));
    }
  }, [id]);

  // 화면에 들어올 때마다 새로 불러옴 (리뷰를 쓰고 돌아오면 바로 보이게)
  useFocusEffect(
    useCallback(() => {
      void fetchPlace();
    }, [fetchPlace]),
  );

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/chat"));

  // 카카오맵 열기 (앱이 있으면 앱, 없으면 브라우저)
  const openMap = (url: string) => Linking.openURL(url).catch(() => setMessage("지도를 열지 못했어요."));

  if (load.state !== "ready") {
    return (
      <Screen title="점포 미니 홈" onBack={goBack}>
        <View style={styles.center}>
          {load.state === "loading" ? (
            <ActivityIndicator color={colors.bg.brand} accessibilityLabel="가게 정보를 불러오는 중" />
          ) : (
            <AppText style={styles.centerText}>
              {load.state === "missing"
                ? "가게 정보를 찾을 수 없어요."
                : "서버에 연결하지 못해 가게 정보를 불러오지 못했어요."}
            </AppText>
          )}
          {load.state === "failed" && <Button label="다시 시도" onPress={() => void fetchPlace()} />}
        </View>
      </Screen>
    );
  }

  const p = load.place;
  const spot = `${encodeURIComponent(p.name)},${p.latitude},${p.longitude}`;
  const caution = uncheckedText(p);

  return (
    <Screen title="점포 미니 홈" onBack={goBack}>
      <ScrollView style={styles.fill} contentContainerStyle={styles.body}>
        {/* 대표 사진 (상인이 등록) */}
        <View style={styles.photo}>
          {p.image_url ? (
            <Image source={{ uri: p.image_url }} style={styles.photoImage} accessibilityLabel={`${p.name} 대표 사진`} />
          ) : (
            <AppText variant="caption13" color={colors.text.brand}>
              아직 등록된 사진이 없어요
            </AppText>
          )}
        </View>

        {/* 이름 + 오늘 영업 상태 (상인이 입력했을 때만 칩을 보여 줌) */}
        <View style={styles.titleRow}>
          <AppText variant="title22" style={styles.shrink}>
            {p.name}
          </AppText>
          {p.today && <StatusChip status={DAILY_STATUS[p.today.status]} />}
        </View>
        <AppText variant="caption13" color={colors.text.secondary}>
          {[p.market_name, p.category].filter(Boolean).join(" · ")}
        </AppText>
        <AppText variant="caption13" color={p.today ? colors.status.open.fg : colors.text.secondary}>
          {todayText(p)}
        </AppText>
        {(p.review_count > 0 || p.parcel_ok) && (
          <View style={styles.badges}>
            {p.review_count > 0 && <Badge type="방문 인증" />}
            {p.parcel_ok && <Badge type="택배 가능" />}
          </View>
        )}

        {/* 사장님 소식 — 기간이 끝나면 서버가 보내지 않음 */}
        {p.notice && (
          <View style={styles.news}>
            <View style={styles.newsTop}>
              <AppText variant="body16Medium" color={colors.text.brand}>
                사장님 소식
              </AppText>
              <AppText variant="caption13" color={colors.text.secondary}>
                {untilText(p.notice.ends_at)}
              </AppText>
            </View>
            <AppText variant="body16Medium">{p.notice.content}</AppText>
          </View>
        )}

        {/* 가게 정보 */}
        <View style={styles.card}>
          <Row label="영업" value={hoursText(p)} />
          <Row label="메뉴" value={menuTexts(p.menus).join(" · ")} />
          <Row label="결제" value={p.payment_methods.join(" · ")} />
          <Row label="전화" value={p.phone ?? ""} />
          <Row label="위치" value={p.address ?? ""} />
          <Pressable
            accessibilityRole="link"
            hitSlop={8}
            style={({ pressed }) => [styles.mapLink, pressed && { opacity: 0.6 }]}
            onPress={() => openMap(p.map_url ?? `https://map.kakao.com/link/map/${spot}`)}
          >
            <AppText variant="body16Medium" color={colors.text.brand}>
              지도에서 보기 ›
            </AppText>
          </Pressable>
          {caution && (
            <AppText variant="caption13" color={colors.status.early.fg}>
              {caution}
            </AppText>
          )}
        </View>

        {/* 인증 리뷰 요약 */}
        <View style={[styles.card, styles.reviews]}>
          <AppText variant="body16Medium">
            {p.review_count > 0 ? `인증 리뷰 ${p.review_count}개 · ★ ${p.review_average?.toFixed(1)}` : "인증 리뷰"}
          </AppText>
          {p.review_count === 0 && (
            <AppText variant="caption13" color={colors.text.secondary}>
              아직 리뷰가 없어요. 방문하고 첫 리뷰를 남겨 주세요.
            </AppText>
          )}
          {p.recent_reviews.map((text, i) => (
            <AppText key={i} variant="caption13" color={colors.text.secondary} numberOfLines={2}>
              · {text}
            </AppText>
          ))}
        </View>

        {p.base_date && (
          <AppText variant="caption13" color={colors.text.secondary}>
            기준일 {p.base_date.replaceAll("-", ".")} · 출처 공공데이터·직접 조사
          </AppText>
        )}
      </ScrollView>

      {/* 아래 고정 버튼 */}
      <View style={[styles.footer, { paddingBottom: spacing.xl + insets.bottom }]}>
        {(message || posted) && (
          <AppText variant="caption13" color={colors.text.brand} accessibilityLiveRegion="polite">
            {message ?? "리뷰를 올렸어요. 고마워요!"}
          </AppText>
        )}
        <View style={styles.footerRow}>
          <Button
            label="길찾기"
            variant="secondary"
            style={styles.fill}
            onPress={() => openMap(`https://map.kakao.com/link/to/${spot}`)}
          />
          {/* QR로 인증했는지는 리뷰 화면(SC-19)이 확인하고, 안 했으면 QR 찍기로 안내함 */}
          <Button
            label="인증 리뷰 쓰기"
            style={styles.fill}
            onPress={() => router.push({ pathname: "/review/[id]", params: { id } })}
          />
        </View>
      </View>
    </Screen>
  );
}

/** 가게 정보 한 줄: 왼쪽 이름 + 오른쪽 내용. 내용이 없으면 "정보 없음" */
function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText variant="body16Medium" color={colors.text.secondary} style={styles.rowLabel}>
        {label}
      </AppText>
      <AppText color={value ? colors.text.primary : colors.text.secondary} style={styles.fill}>
        {value || "정보 없음"}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg, padding: spacing.xxl },
  centerText: { textAlign: "center" },
  body: { padding: spacing.lg, gap: 10 }, // Figma 값 10 (토큰 없음)
  photo: {
    height: 130, // Figma 값
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: colors.bg.brandSubtle,
    borderRadius: radius.lg,
  },
  photoImage: { width: "100%", height: "100%" },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  badges: { flexDirection: "row", gap: 6 }, // Figma 값 6 (토큰 없음)
  news: {
    gap: 2,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.bg.accentSubtle,
    borderRadius: 12, // Figma 값 12 (토큰 없음)
  },
  newsTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  card: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    backgroundColor: colors.bg.surface,
    borderRadius: radius.lg,
  },
  reviews: { gap: 6 },
  row: { flexDirection: "row", gap: spacing.md },
  rowLabel: { width: 40 },
  mapLink: { alignSelf: "flex-start", marginLeft: 40 + spacing.md }, // 위치 내용과 줄 맞춤
  footer: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.bg.surface,
  },
  footerRow: { flexDirection: "row", gap: spacing.sm },
});
