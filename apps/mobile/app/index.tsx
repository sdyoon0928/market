// 임시 첫 화면 — 디자인시스템 색·글꼴로 바꿈 (실제 여행자 탭 화면은 다음 단계에서)
import { useRouter } from "expo-router";
import { SafeAreaView, StyleSheet, View } from "react-native";
import { AppText, Button } from "@/components";
import { colors, radius, spacing } from "@/theme";

export default function HomeScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.hero}>
        <AppText variant="label12" color={colors.text.brand}>
          광주·전남 전통시장 여행
        </AppText>
        <AppText variant="display28" style={styles.title}>
          장날에 맞춰{"\n"}오늘의 길을 만들어요.
        </AppText>
        <AppText color={colors.text.secondary} style={styles.description}>
          시장과 주변 명소를 이동시간까지 고려해 한 번에 추천해 드립니다.
        </AppText>
        <Button label="여행 계획 시작하기" fullWidth onPress={() => router.push("/planner")} />
      </View>
      <View style={styles.card}>
        <AppText variant="heading18">MVP 개발 중</AppText>
        <AppText variant="caption13" color={colors.text.secondary}>
          디자인시스템 부품을 먼저 만들었어요.
        </AppText>
        <Button label="부품 모음 보기" variant="secondary" onPress={() => router.push("/components")} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg.canvas, padding: spacing.xxl },
  hero: { flex: 1, justifyContent: "center", gap: spacing.lg },
  title: { marginTop: spacing.sm },
  description: { marginBottom: spacing.sm },
  card: {
    gap: spacing.sm,
    padding: spacing.xl,
    marginBottom: spacing.xl,
    backgroundColor: colors.bg.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border.default,
  },
});
