// 화면 아래 고정 버튼이 휴대폰의 홈 버튼 줄(또는 홈 막대)에 가리지 않게 띄울 높이
// 글자를 입력하는 화면에서는 useSafeAreaInsets().bottom 대신 이것을 씀
//
// 이유: 안드로이드에서 키보드가 뜨면 insets.bottom이 키보드 높이만큼 커지는 경우가 있어,
//       그대로 쓰면 버튼이 화면 위쪽까지 밀려 올라가 입력칸을 가림 (갤럭시에서 확인)
import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";

export function useBottomInset(): number {
  const { bottom } = useSafeAreaInsets();
  const [typing, setTyping] = useState(false); // 키보드가 떠 있는지

  useEffect(() => {
    // 아이폰은 키보드가 움직이기 시작할 때, 안드로이드는 다 뜬 뒤에만 알려 줌
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => setTyping(true));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (typing) return 0; // 홈 버튼 줄은 키보드 아래에 있으므로 띄울 필요 없음
  // 키보드가 뜨고 내려가는 짧은 사이에도 튀지 않게, 앱을 켰을 때의 높이보다 커지지 않게 함
  if (Platform.OS === "android" && initialWindowMetrics) return Math.min(bottom, initialWindowMetrics.insets.bottom);
  return bottom;
}
