// 상인 하단 4탭 틀: 홈 SC-13 · 리뷰·개선 SC-09 · 쿠폰 SC-29 · 마이 SC-17
import { View } from "react-native";
import { Tabs } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MerchantTabBar, type MerchantTab } from "@/components";
import { colors } from "@/theme";

export default function MerchantLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state, navigateToTab }) => {
        // 홈 화면 파일 이름은 index(주소 /merchant)라서 탭 키 home과 서로 바꿔 줌
        const name = state.routes[state.index].name;
        return (
          <View style={{ paddingBottom: insets.bottom, backgroundColor: colors.bg.surface }}>
            <MerchantTabBar
              active={(name === "index" ? "home" : name) as MerchantTab}
              onChange={(tab) => {
                const route = state.routes.find((r) => r.name === (tab === "home" ? "index" : tab));
                if (route) navigateToTab(route.key);
              }}
            />
          </View>
        );
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="review" />
      <Tabs.Screen name="coupon" />
      <Tabs.Screen name="my" />
    </Tabs>
  );
}
