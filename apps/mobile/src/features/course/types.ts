// 코스 화면(SC-06)에서 쓰는 데이터 모양 — 이름은 ERD v2.2 테이블과 맞춤
import type { BadgeType, StoreStatus } from "@/components";

/** 코스 시간대 (trip_plan.slot: MORNING / AFTERNOON / EVENING). 오전은 FR-095(Should) */
export type CourseSlot = "morning" | "afternoon" | "evening";

/** 시간대별 화면 글자 — tab: 코스 결과의 전환 버튼, hour: 조건 확인 말풍선의 시각 */
export const SLOT_INFO: Record<CourseSlot, { name: string; tab: string; hour: number }> = {
  morning: { name: "오전", tab: "오전 9~12시", hour: 9 },
  afternoon: { name: "오후", tab: "오후 14~18시", hour: 14 },
  evening: { name: "저녁", tab: "저녁 19시~", hour: 19 },
};

export const SLOT_ORDER: CourseSlot[] = ["morning", "afternoon", "evening"];

/** 점포 한 곳 (place + store_daily_status). 시각은 계산하기 쉽게 '0시부터 몇 분'으로 저장 (예: 21시 = 1260) */
export type Store = {
  id: string;
  name: string;
  status: StoreStatus;
  badges: BadgeType[];
  /** 카드 굵은 줄 */
  menu: string;
  /** 카드 작은 줄: 평소 영업시간 · 위치 */
  hours: string;
  /** 바꾸기 후보 시트의 한 줄 요약 */
  summary: string;
  /** 추천 이유 (trip_plan_item.recommendation_reason) */
  reason: string;
  /** 머무는 시간(분) (trip_plan_item.stay_minutes) */
  stayMin: number;
  /** 오늘 닫는 시각 (0시부터 몇 분) */
  closeMin: number;
};

/** 챗봇이 문장에서 뽑아낸 여행 조건 (chat_message.extracted_slots) */
export type TripConditions = {
  /** 도착 거점 — 예: 광주송정역 */
  hub: string;
  /** 요일 한 글자 — 예: 금 */
  day: string;
  slot: CourseSlot;
  /** 동행 — 예: 2명 (말하지 않았으면 없음) */
  party?: string;
};

/** 화면에 보여 줄 방문지: 점포 + 계산된 도착 시각 */
export type CourseStop = { store: Store; arriveMin: number; closedOnArrival: boolean };
