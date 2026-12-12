// 앱 전체 틀 — 글꼴(Noto Sans KR)을 먼저 불러온 뒤 화면을 보여 줌
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colors, textStyles, useAppFonts } from "@/theme";

export default function RootLayout() {
  const fontsReady = useAppFonts();
  // 글꼴을 불러오는 동안은 빈 화면 (보통 1초 이내)
  if (!fontsReady) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg.surface },
          headerTitleStyle: { ...textStyles.heading18, color: colors.text.primary },
          contentStyle: { backgroundColor: colors.bg.canvas },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="planner" options={{ title: "여행 조건" }} />
        {/* 개발용: 공통 부품을 한 화면에서 확인 (Figma 02_디자인시스템과 비교용) */}
        <Stack.Screen name="components" options={{ title: "부품 모음" }} />
      </Stack>
    </>
  );
}
