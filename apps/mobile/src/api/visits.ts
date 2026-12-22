// QR 방문 인증 API — 서버 응답(schemas.py VisitResult)
import { requestAsMe } from "./guest";

export type VisitResult = {
  /** 인증됨 · 오늘 이미 인증함 · 상인 본인 가게 */
  result: "VERIFIED" | "ALREADY" | "OWN_STORE";
  place_id: string;
  place_name: string;
  coins: number;
  visit_coins: number;
  stamp_coins: number;
  balance: number;
  stamp: { market_name: string; visited: number; need: number; earned_now: boolean } | null;
  badge_earned: boolean;
};

/** code = QR에서 읽은 글자나 직접 입력한 주소, method = 찍었는지(QR) 입력했는지(URL) */
export const verifyVisit = (code: string, method: "QR" | "URL") =>
  requestAsMe<VisitResult>("/visits", { code: code.slice(0, 300), method });

// 방금 인증한 결과 — QR 화면에서 인증 완료 화면으로 넘겨 줌 (앱 메모리에만 있음)
let last: VisitResult | null = null;
export const setLastVisit = (visit: VisitResult) => {
  last = visit;
};
export const getLastVisit = () => last;
