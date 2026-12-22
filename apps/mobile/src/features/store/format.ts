// 점포 정보를 화면 글자로 바꾸는 규칙 — 코스 카드(SC-06)와 점포 미니 홈(SC-22)이 함께 씀
// 확인하지 않은 정보는 확인한 것처럼 보이지 않게 '(추정)', '시장 공통', '방문 전 확인 필요'를 붙임
import type { StoreStatus } from "@/components";
import { formatTime } from "@/features/course/logic";

export type ApiMenu = { name: string; price: number | null; estimated: boolean };
export type ApiDailyStatus = "NORMAL" | "EARLY_CLOSE" | "LATE_OPEN" | "DAY_OFF";

/** 서버의 영업 상태 → 상태 칩 */
export const DAILY_STATUS: Record<ApiDailyStatus, StoreStatus> = {
  NORMAL: "open",
  EARLY_CLOSE: "early",
  LATE_OPEN: "late",
  DAY_OFF: "off",
};

/** 메뉴 한 줄씩 — 예: "미니 식빵 4,000원", "국수(추정)" */
export function menuTexts(menus: ApiMenu[]): string[] {
  return menus.map(
    (m) => `${m.name}${m.price ? ` ${m.price.toLocaleString("ko-KR")}원` : ""}${m.estimated ? "(추정)" : ""}`,
  );
}

type Hours = {
  open_min: number | null;
  close_min: number | null;
  hours_checked: boolean;
  closed_days: string | null;
};

/** 영업시간 · 휴무일 — 예: "시장 공통 11:00–22:00 · 휴무 매월 둘째·넷째 월요일". 모르면 빈 글자 */
export function hoursText(s: Hours): string {
  const parts: string[] = [];
  if (s.open_min !== null && s.close_min !== null) {
    parts.push(`${s.hours_checked ? "영업" : "시장 공통"} ${formatTime(s.open_min)}–${formatTime(s.close_min)}`);
  }
  if (s.closed_days) parts.push(s.closed_days.startsWith("연중무휴") ? s.closed_days : `휴무 ${s.closed_days}`);
  return parts.join(" · ");
}

/** "방문 전 확인 필요: 영업시간·메뉴". 모두 확인했으면 없음 */
export function uncheckedText(s: {
  hours_checked: boolean;
  location_checked: boolean;
  menus: ApiMenu[];
}): string | undefined {
  const items = [
    s.hours_checked ? null : "영업시간",
    s.menus.length > 0 && s.menus.every((m) => !m.estimated) ? null : "메뉴",
    s.location_checked ? null : "시장 안 위치",
  ].filter(Boolean);
  return items.length ? `방문 전 확인 필요: ${items.join("·")}` : undefined;
}
