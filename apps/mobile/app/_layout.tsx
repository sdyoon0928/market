// 앱 전체 틀 — 글꼴(Noto Sans KR)을 먼저 불러온 뒤 화면을 보여 줌
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { CourseProvider } from "@/features/course/CourseContext";
import { colors, textStyles, useAppFonts } from "@/theme";

export default function RootLayout() {
  const fontsReady = useAppFonts();
  // 글꼴을 불러오는 동안은 빈 화면 (보통 1초 이내)
  if (!fontsReady) return null;

  return (
    // 코스 상태는 챗봇·코스 결과·일정표가 함께 쓰므로 가장 바깥에서 감쌈
    <CourseProvider>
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
        {/* 여행자 하단 5탭 (SC-00) · 상인 하단 4탭 — 제목줄은 각 화면이 직접 그림 */}
        <Stack.Screen name="(traveler)" options={{ headerShown: false }} />
        <Stack.Screen name="merchant" options={{ headerShown: false }} />
        {/* 탭 위에 덮이는 상세 화면 */}
        <Stack.Screen name="course" options={{ headerShown: false }} />
        <Stack.Screen name="store/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="review/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="visit-done" options={{ headerShown: false }} />
        <Stack.Screen name="conversations" options={{ headerShown: false }} />
        <Stack.Screen name="planner" options={{ headerShown: false }} />
        {/* 개발용: 공통 부품을 한 화면에서 확인 (Figma 02_디자인시스템과 비교용) */}
        <Stack.Screen name="components" options={{ title: "부품 모음" }} />
      </Stack>
    </CourseProvider>
  );
}
