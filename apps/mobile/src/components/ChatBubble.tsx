// ChatBubble — 챗봇 말풍선 (SC-05 · SC-11). 여행자 = 쪽빛 오른쪽, AI = 흰색 왼쪽. 최대 폭 280
import { StyleSheet, View } from "react-native";
import { colors } from "@/theme";
import { AppText } from "./AppText";

type Props = { sender: "traveler" | "ai"; text: string };

export function ChatBubble({ sender, text }: Props) {
  const isAi = sender === "ai";
  return (
    <View style={[styles.bubble, isAi ? styles.ai : styles.traveler]}>
      <AppText variant="body16" color={isAi ? colors.text.primary : colors.text.onBrand}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    maxWidth: 280,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  // 여행자: 오른쪽, 오른쪽 아래 모서리만 4 (꼬리)
  traveler: {
    alignSelf: "flex-end",
    backgroundColor: colors.bg.brand,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 4,
  },
  // AI: 왼쪽, 왼쪽 아래 모서리만 4, 흰 바탕 + 테두리
  ai: {
    alignSelf: "flex-start",
    backgroundColor: colors.bg.surface,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 16,
  },
});
