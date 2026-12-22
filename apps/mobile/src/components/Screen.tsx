// Screen — 모든 화면의 바깥 틀: 휴대폰 위쪽(시계·노치) 여백 + 제목줄(AppHeader) + 한지 바탕
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/theme";
import { AppHeader } from "./AppHeader";

type Props = {
  title: string;
  /** 상세 화면이면 뒤로 가기 동작을 넘김 */
  onBack?: () => void;
  children: ReactNode;
};

export function Screen({ title, onBack, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <View style={{ height: insets.top, backgroundColor: colors.bg.surface }} />
      <AppHeader title={title} onBack={onBack} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg.canvas },
});
