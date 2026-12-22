// SC-05 챗봇 (탭2) — 한 문장으로 여행 조건을 말하면 코스를 만들어 줌 (FR-016·017·021·068·079)
// 흐름(P2): 문장 입력 → 조건 뽑기 → 빠진 조건 다시 묻기 → 만드는 중 → 코스 결과(SC-06)
// 도착지·동행은 한 번 말하면 기억해서, 다음 코스는 "일요일 저녁도"만 말해도 만들어짐
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";
import { useIsFocused, useRouter } from "expo-router";
import { recommendCourse } from "@/api/courses";
import { AppText, Button, ChatBubble, Dot, Screen } from "@/components";
import { askMissing, isComplete, parseMessage, startNew, summarize } from "@/features/chat/parseMessage";
import { useCourse, type ChatIntent } from "@/features/course/CourseContext";
import { formatDate } from "@/features/course/logic";
import { SLOT_INFO, type CourseSlot, type TripConditions } from "@/features/course/types";
import { UnsavedDialog } from "@/features/course/UnsavedDialog";
import { colors, radius, spacing, textStyles } from "@/theme";

type Message = { id: number; sender: "traveler" | "ai"; text: string };

const TRAVEL_STYLE = "먹거리·야시장"; // 여행 스타일 (app_user.preferences) — 회원가입 연결 전까지 고정
const EXAMPLES = ["토요일 오전 장보기", "부모님이랑 5일장"];

const GREETING = "어디에 도착해서 언제 시장에 가고 싶은지 한 문장으로 말해 주세요.";

// 코스 화면에서 넘어왔을 때의 안내 — 대화로 고치기(SC-11)는 아직 없어서 솔직하게 알려 줌
const INTENT_TEXT: Record<Exclude<ChatIntent, "new">, string> = {
  edit: "대화로 고치기는 준비 중이에요. 지금은 코스 화면의 [빼기]·[바꾸기]·▲▼로 고치거나, 새 조건을 말하면 다시 만들어 드려요.",
  add: "대화로 장소 추가하기는 준비 중이에요. 새 조건을 말하면 코스를 다시 만들어 드려요.",
  find: "대화로 다른 곳 찾기는 준비 중이에요. 새 조건을 말하면 코스를 다시 만들어 드려요.",
};

export default function ChatScreen() {
  const router = useRouter();
  const { trip, known, setKnown, createTrip, chatIntent, setChatIntent } = useCourse();

  const [messages, setMessages] = useState<Message[]>([{ id: 0, sender: "ai", text: GREETING }]);
  const [input, setInput] = useState("");
  const [making, setMaking] = useState<CourseSlot | null>(null); // 만드는 중인 코스
  const [lastSlot, setLastSlot] = useState<CourseSlot | null>(null); // 다 만든 코스

  const [pending, setPending] = useState<TripConditions | null>(null); // 저장 안내창 때문에 기다리는 조건

  const [failed, setFailed] = useState<TripConditions | null>(null); // 서버 연결에 실패한 조건 (다시 시도용)

  const nextId = useRef(1);
  const scroll = useRef<ScrollViewInstance>(null);

  // 만드는 동안 다른 탭으로 옮겼는지 확인용
  const isFocused = useIsFocused();
  const focused = useRef(isFocused);
  useEffect(() => {
    focused.current = isFocused;
  }, [isFocused]);

  const say = (sender: Message["sender"], text: string) =>
    setMessages((list) => [...list, { id: nextId.current++, sender, text }]);

  // 코스 화면에서 [대화로 수정]·[+ 장소 추가] 등을 누르고 온 경우 안내 한 번
  useEffect(() => {
    if (!chatIntent) return;
    if (chatIntent === "new") startNewCourse();
    else say("ai", INTENT_TEXT[chatIntent]);
    setChatIntent(null);
  }, [chatIntent, setChatIntent]);

  // [+ 새 코스 만들기] — 요일·시간대만 비우고 도착지·동행은 그대로 둠
  const startNewCourse = () => {
    const kept = { hub: known.hub, party: known.party };
    setKnown(kept);
    say("ai", startNew(kept));
  };

  const send = (raw: string) => {
    const text = raw.trim();
    if (!text || making) return; // 빈 문장이거나 만드는 중이면 무시
    setInput("");
    setFailed(null);
    say("traveler", text);

    const merged = { ...known, ...parseMessage(text) }; // 이번에 말한 것만 덮어쓰고 나머지는 기억한 값
    setKnown(merged);
    if (!isComplete(merged)) {
      say("ai", askMissing(merged)); // P2-04a 다시 묻기
      return;
    }

    // 지금 코스를 아직 저장하지 않았으면 사라지기 전에 먼저 물어봄
    if (trip && trip.unsaved.length > 0) setPending(merged);
    else make(merged);
  };

  const make = (merged: TripConditions) => {
    setPending(null);
    // 직전 코스와 같은 도착지·동행이면 '앞에서 말한 그대로'라고 알려 줌
    const kept: string[] = [];
    if (trip && trip.conditions.hub === merged.hub) kept.push("도착지");
    if (trip && merged.party && trip.conditions.party === merged.party) kept.push("동행");
    say("ai", summarize(merged, TRAVEL_STYLE, kept));
    void request(merged);
  };

  // 서버에 코스를 부탁하고 결과를 알려 줌
  const request = async (merged: TripConditions) => {
    const { slot } = merged;
    setFailed(null);
    setMaking(slot);
    try {
      const plan = await recommendCourse(merged);
      const market = plan.slots[slot].market?.name;
      const count = plan.courses[slot].length;
      const when = `${formatDate(plan.travelDate)} ${SLOT_INFO[slot].name}`;
      if (plan.notice) say("ai", plan.notice);

      if (count === 0) {
        // 여는 점포가 없으면 보던 코스는 그대로 두고 다른 조건을 물어봄 (도착지·동행은 기억)
        setKnown({ hub: merged.hub, party: merged.party });
        say("ai", `${when}에 ${market ? `${market}에서 ` : ""}여는 점포 정보를 찾지 못했어요. 다른 요일·시간대나 시장을 말해 주세요.`);
        return;
      }
      createTrip(merged, plan); // 도착지·동행은 이 안에서 계속 기억함
      setLastSlot(slot);
      say("ai", `${when} ${market} 코스를 만들었어요.${count === 1 ? " 이 시간에 여는 곳이 한 곳뿐이라 한 곳만 넣었어요." : ""}`);
      // 다른 탭을 보고 있으면 화면을 갑자기 바꾸지 않음 (아래 버튼으로 열 수 있음)
      if (focused.current) router.push({ pathname: "/course", params: { slot } });
    } catch {
      say("ai", "서버에 연결하지 못해 코스를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.");
      setFailed(merged);
    } finally {
      setMaking(null);
    }
  };

  return (
    <Screen title="챗봇">
      {/* 키보드가 올라오면 입력창이 가리지 않게 겹친 만큼 밀어 올림 */}
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <View style={styles.body}>
          {/* 여행 스타일 + 이전 대화 */}
          <View style={styles.topRow}>
            <View style={styles.styleChip}>
              <AppText variant="label12" color={colors.text.brand}>
                여행 스타일 · {TRAVEL_STYLE}
              </AppText>
            </View>
            <Button label="이전 대화" variant="ghost" onPress={() => router.push("/conversations")} />
          </View>

          {/* 대화 — 새 말풍선이 생기면 맨 아래로 */}
          <ScrollView
            ref={scroll}
            style={styles.messages}
            contentContainerStyle={styles.messagesContent}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          >
            {messages.map((m) => (
              <ChatBubble key={m.id} sender={m.sender} text={m.text} />
            ))}
            {making && (
              <View style={styles.progress} accessibilityLiveRegion="polite">
                <Dot color={colors.bg.brand} size={8} />
                <AppText variant="caption13" color={colors.text.secondary} style={styles.shrink}>
                  {SLOT_INFO[making].name} 코스 만드는 중 — 영업시간·휴무일·장날 확인 중
                </AppText>
              </View>
            )}
            {failed && (
              <View style={styles.afterCourse}>
                <Button label="다시 시도" onPress={() => void request(failed)} />
              </View>
            )}
            {!making && !failed && trip && lastSlot && (
              <View style={styles.afterCourse}>
                <Button label="+ 새 코스 만들기" onPress={startNewCourse} />
                <Button
                  label="만든 코스 보기"
                  variant="secondary"
                  onPress={() => router.push({ pathname: "/course", params: { slot: lastSlot } })}
                />
              </View>
            )}
          </ScrollView>

          {/* 예시 문장 — 누르면 바로 보냄 */}
          <View style={styles.examples}>
            {EXAMPLES.map((e) => (
              <Pressable
                key={e}
                onPress={() => send(e)}
                disabled={!!making}
                hitSlop={6}
                accessibilityRole="button"
                style={({ pressed }) => [styles.example, (pressed || making) && { opacity: 0.6 }]}
              >
                <AppText variant="caption13">{e}</AppText>
              </Pressable>
            ))}
          </View>

          {/* 입력창 */}
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => send(input)}
              submitBehavior="submit" // 보낸 뒤에도 키보드를 그대로 둠
              returnKeyType="send"
              maxLength={200}
              placeholder="한 문장으로 말해 주세요"
              placeholderTextColor={colors.text.secondary}
              accessibilityLabel="여행 조건 입력"
            />
            <Pressable
              onPress={() => send(input)}
              disabled={!input.trim() || !!making}
              accessibilityRole="button"
              accessibilityLabel="보내기"
              style={({ pressed }) => [styles.send, (pressed || making) && { opacity: 0.6 }]}
            >
              <AppText variant="heading18" color={colors.text.onBrand}>
                ↑
              </AppText>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <UnsavedDialog
        visible={!!pending}
        onContinue={() => pending && make(pending)}
        onCancel={() => setPending(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { flex: 1, padding: spacing.lg, gap: spacing.md },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  styleChip: {
    paddingHorizontal: 10,
    paddingVertical: spacing.xs,
    backgroundColor: colors.bg.brandSubtle,
    borderRadius: radius.full,
  },
  messages: { flex: 1 },
  messagesContent: { gap: spacing.md },
  progress: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bg.surface,
    borderRadius: radius.md,
  },
  shrink: { flexShrink: 1 },
  afterCourse: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  examples: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  example: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radius.full,
  },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: 6,
    paddingVertical: 6,
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radius.full,
  },
  input: {
    ...textStyles.body16,
    lineHeight: undefined, // 아이폰에서 입력 글자가 위로 치우치지 않게 줄 높이는 뺌
    flex: 1,
    minWidth: 0,
    height: 40,
    padding: 0,
    color: colors.text.primary,
    // 웹에서 입력칸을 눌렀을 때 생기는 네모 테두리 없앰
    ...(Platform.OS === "web" ? { outlineWidth: 0 } : null),
  },
  send: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg.brand,
    borderRadius: 20,
  },
});
