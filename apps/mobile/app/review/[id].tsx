// SC-19 인증 리뷰 쓰기 — QR로 방문을 인증한 사람만 별점·한 줄 리뷰·개선 요청을 남김 (FR-043)
// 개선 요청은 상인 화면(SC-09)에만 전달되고 공개 리뷰에는 보이지 않음
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError } from "@/api/client";
import { getMyVisit, IMPROVE_CATEGORIES, postReview, type ImproveCategory, type MyVisit } from "@/api/reviews";
import { AppText, Badge, Button, Screen } from "@/components";
import { formatTime } from "@/features/course/logic";
import { colors, radius, spacing, textStyles } from "@/theme";

const MAX_REVIEW = 100;
const MAX_IMPROVE = 200;
const STARS = [1, 2, 3, 4, 5];

type Load = { state: "loading" | "failed" } | { state: "ready"; visit: MyVisit | null };

/** "오늘 19:24 QR 인증" 또는 "어제 19:24 QR 인증" (24시간 안이라 둘 중 하나) */
function visitedText(iso: string): string {
  const d = new Date(iso);
  const day = d.toDateString() === new Date().toDateString() ? "오늘" : "어제";
  return `${day} ${formatTime(d.getHours() * 60 + d.getMinutes())} QR 인증`;
}

export default function ReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [rating, setRating] = useState(0); // 0 = 아직 고르지 않음
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<ImproveCategory | null>(null);
  const [wish, setWish] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    setLoad({ state: "loading" });
    try {
      setLoad({ state: "ready", visit: await getMyVisit(id) });
    } catch {
      setLoad({ state: "failed" });
    }
  }, [id]);

  useEffect(() => {
    void check();
  }, [check]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/qr"));
  const goStore = (params: { id: string; posted?: string }) => router.dismissTo({ pathname: "/store/[id]", params });

  // 글을 고치면 앞에서 나온 오류 안내를 지움
  const edit = (set: (text: string) => void) => (text: string) => {
    setError(null);
    set(text);
  };

  const submit = async () => {
    setSending(true);
    setError(null);
    try {
      await postReview({
        place_id: id,
        rating,
        content: content.trim(),
        // 글만 쓰고 종류를 안 골랐으면 '기타'로 보냄
        improvement: category || wish.trim() ? { category: category ?? "기타", content: wish.trim() } : null,
      });
      goStore({ id, posted: "1" });
    } catch (e) {
      setError((e instanceof ApiError && e.detail) || "리뷰를 올리지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    } finally {
      setSending(false);
    }
  };

  // 불러오는 중 · 연결 실패 · 인증 안 함 · 이미 씀
  const visit = load.state === "ready" ? load.visit : null;
  if (!visit || visit.reviewed) {
    return (
      <Screen title="리뷰 쓰기" onBack={goBack}>
        <View style={styles.center}>
          {load.state === "loading" && (
            <ActivityIndicator color={colors.bg.brand} accessibilityLabel="방문 기록을 확인하는 중" />
          )}
          {load.state === "failed" && (
            <>
              <AppText style={styles.centerText}>서버에 연결하지 못했어요.</AppText>
              <Button label="다시 시도" onPress={() => void check()} />
            </>
          )}
          {load.state === "ready" && !visit && (
            <>
              <AppText variant="heading18">방문 인증이 필요해요</AppText>
              <AppText color={colors.text.secondary} style={styles.centerText}>
                가게에 붙은 QR을 찍고 24시간 안에 리뷰를 쓸 수 있어요.
              </AppText>
              <Button label="QR 찍으러 가기" onPress={() => router.dismissTo("/qr")} />
            </>
          )}
          {visit?.reviewed && (
            <>
              <AppText variant="heading18">이 방문의 리뷰는 이미 올렸어요</AppText>
              <AppText color={colors.text.secondary} style={styles.centerText}>
                다음에 다시 방문해서 QR을 찍으면 새 리뷰를 쓸 수 있어요.
              </AppText>
              <Button label="가게 정보 보기" onPress={() => goStore({ id })} />
            </>
          )}
        </View>
      </Screen>
    );
  }

  return (
    <Screen title="리뷰 쓰기" onBack={goBack}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <ScrollView style={styles.fill} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {/* 어느 가게를 언제 인증했는지 */}
          <View style={styles.store}>
            <View style={styles.fill}>
              <AppText variant="body16Medium">{visit.place_name}</AppText>
              <AppText variant="caption13" color={colors.text.secondary}>
                {[visit.market_name, visitedText(visit.visited_at)].filter(Boolean).join(" · ")}
              </AppText>
            </View>
            <Badge type="방문 인증" />
          </View>

          {/* 별점 */}
          <AppText variant="caption13" color={colors.text.secondary}>
            별점
          </AppText>
          <View style={styles.stars} accessibilityRole="radiogroup">
            {STARS.map((n) => (
              <Pressable
                key={n}
                onPress={() => setRating(n)}
                accessibilityRole="radio"
                accessibilityLabel={`별점 ${n}점`}
                accessibilityState={{ checked: rating === n }}
                style={styles.star}
              >
                <AppText variant="display28" color={colors.bg.accent}>
                  {n <= rating ? "★" : "☆"}
                </AppText>
              </Pressable>
            ))}
          </View>

          {/* 한 줄 리뷰 */}
          <AppText variant="caption13" color={colors.text.secondary}>
            한 줄 리뷰 (선택)
          </AppText>
          <View style={styles.box}>
            <TextInput
              style={[styles.input, styles.reviewInput]}
              value={content}
              onChangeText={edit(setContent)}
              multiline
              maxLength={MAX_REVIEW}
              placeholder="무엇이 좋았나요?"
              placeholderTextColor={colors.text.secondary}
              accessibilityLabel="한 줄 리뷰"
            />
            <AppText variant="caption13" color={colors.text.secondary} style={styles.count}>
              {content.length} / {MAX_REVIEW}
            </AppText>
          </View>

          {/* 개선 요청 — 상인에게만 보임 */}
          <View style={styles.improve}>
            <AppText variant="body16Medium" color={colors.text.brand}>
              상인에게 개선 요청 (선택) — 상인에게만 보여요
            </AppText>
            <View style={styles.chips}>
              {IMPROVE_CATEGORIES.map((c) => {
                const on = c === category;
                return (
                  <Pressable
                    key={c}
                    onPress={() => setCategory(on ? null : c)} // 다시 누르면 취소
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    style={[styles.chip, on && { backgroundColor: colors.bg.brand, borderColor: colors.bg.brand }]}
                  >
                    <AppText variant="caption13" color={on ? colors.text.onBrand : colors.text.primary}>
                      {c}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.box}>
              <TextInput
                style={styles.input}
                value={wish}
                onChangeText={edit(setWish)}
                multiline
                maxLength={MAX_IMPROVE}
                placeholder="예: 카드 결제가 되면 좋겠어요"
                placeholderTextColor={colors.text.secondary}
                accessibilityLabel="개선 요청 내용"
              />
            </View>
          </View>
        </ScrollView>

        {/* 별점을 골라야 올릴 수 있음 */}
        <View style={[styles.footer, { paddingBottom: spacing.md + insets.bottom }]}>
          {error && (
            <AppText variant="caption13" color={colors.status.early.fg} accessibilityLiveRegion="polite">
              {error}
            </AppText>
          )}
          <Button
            label={sending ? "올리는 중…" : rating ? "리뷰 올리기" : "별점을 골라 주세요"}
            fullWidth
            disabled={!rating || sending}
            onPress={() => void submit()}
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg, padding: spacing.xxl },
  centerText: { textAlign: "center" },
  body: { padding: spacing.lg, gap: 14 }, // Figma 값 14 (토큰 없음)
  store: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 14,
  },
  stars: { flexDirection: "row", marginLeft: -spacing.sm }, // 별 누르는 칸의 안쪽 여백만큼 왼쪽으로 맞춤
  star: { minWidth: 44, height: 44, alignItems: "center", justifyContent: "center" }, // 손가락으로 누르기 쉬운 크기
  box: {
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: spacing.md,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: 12,
  },
  input: {
    ...textStyles.body16,
    minHeight: 24,
    padding: 0,
    color: colors.text.primary,
    textAlignVertical: "top",
    // 웹에서 입력칸을 눌렀을 때 생기는 네모 테두리 없앰
    ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null),
  },
  reviewInput: { minHeight: 48 },
  count: { textAlign: "right" },
  improve: {
    gap: 10,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    backgroundColor: colors.bg.brandSubtle,
    borderRadius: radius.lg,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radius.full,
  },
  footer: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.bg.surface,
  },
});
