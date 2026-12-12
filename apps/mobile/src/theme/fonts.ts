// Noto Sans KR 글꼴 불러오기 — 앱 시작 시 _layout.tsx 에서 한 번 호출
// 패키지 전체(굵기 9종, 각 6MB)를 가져오지 않도록 쓰는 굵기 3종만 따로 가져옴
import { useFonts } from "expo-font";
import { NotoSansKR_400Regular } from "@expo-google-fonts/noto-sans-kr/400Regular";
import { NotoSansKR_500Medium } from "@expo-google-fonts/noto-sans-kr/500Medium";
import { NotoSansKR_700Bold } from "@expo-google-fonts/noto-sans-kr/700Bold";

/** 글꼴 3종(보통·중간·굵게)을 불러오고, 다 불러왔으면 true 를 돌려줌 */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    NotoSansKR_400Regular,
    NotoSansKR_500Medium,
    NotoSansKR_700Bold,
  });
  // 글꼴을 못 불러와도(오프라인 등) 시스템 글꼴로 화면은 보이게 함
  return loaded || error != null;
}
