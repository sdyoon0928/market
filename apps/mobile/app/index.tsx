// 임시 첫 화면 — 역할을 골라 들어가는 개발용 입구. 로그인(SC-01) 화면을 만들면 바꿀 자리
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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
          시장 안 점포까지, 오전·오후·저녁 코스를 추천해 드려요.
        </AppText>
        <Button label="여행 코스 만들기" fullWidth onPress={() => router.push("/chat")} />
        <Button label="상인 화면 보기" variant="secondary" fullWidth onPress={() => router.push("/merchant")} />
      </View>
      <View style={styles.card}>
        <AppText variant="heading18">MVP 개발 중</AppText>
        <AppText variant="caption13" color={colors.text.secondary}>
          지금은 예시 데이터로 움직여요.
        </AppText>
        <Button label="부품 모음 보기" variant="ghost" onPress={() => router.push("/components")} />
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
