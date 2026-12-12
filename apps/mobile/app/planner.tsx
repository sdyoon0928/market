// 여행 조건 입력 자리 (임시) — 디자인시스템 색·글꼴로 바꿈. 실제 화면은 챗봇 SC-05로 대체 예정
import { StyleSheet, View } from "react-native";
import { AppText } from "@/components";
import { colors, spacing } from "@/theme";

export default function PlannerScreen() {
  return (
    <View style={styles.container}>
      <AppText variant="display28">어떤 여행을 원하세요?</AppText>
      <AppText color={colors.text.secondary}>
        날짜, 출발지, 이동수단, 관심사를 입력하는 화면이 들어갈 자리입니다.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg.canvas, padding: spacing.xxl, gap: spacing.lg },
});
