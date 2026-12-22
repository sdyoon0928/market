// 여행자 하단 5탭 틀 (SC-00): 일정표 · 챗봇 · 시장 · QR 인증 · 마이
// 탭 모양은 공통 부품 TabBar를 쓰고, 여기서는 '어떤 탭이 어떤 화면인지'만 연결
import { View } from "react-native";
import { Tabs } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TabBar, type TravelerTab } from "@/components";
import { colors } from "@/theme";

export default function TravelerLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigateToTab }) => (
        // 아이폰 아래쪽 홈 막대에 탭이 가리지 않게 여백을 줌
        <View style={{ paddingBottom: insets.bottom, backgroundColor: colors.bg.surface }}>
          <TabBar
            active={state.routes[state.index].name as TravelerTab}
            onChange={(tab) => {
              const route = state.routes.find((r) => r.name === tab);
              if (route) navigateToTab(route.key);
            }}
          />
        </View>
      )}
    >
      {/* 파일 이름 = TabBar의 탭 키 */}
      <Tabs.Screen name="schedule" />
      <Tabs.Screen name="chat" />
      <Tabs.Screen name="market" />
      <Tabs.Screen name="qr" />
      <Tabs.Screen name="my" />
    </Tabs>
  );
}
