// SC-07 대화 목록 — 자리만 만든 화면 (다음 단계에서 Figma대로 채움)
import { useRouter } from "expo-router";
import { ComingSoon, Screen } from "@/components";

export default function ConversationsScreen() {
  const router = useRouter();
  return (
    <Screen title="이전 대화" onBack={() => router.dismissTo("/chat")}>
      <ComingSoon code="SC-07" description="지난 대화를 이어서 할 수 있어요." />
    </Screen>
  );
}
