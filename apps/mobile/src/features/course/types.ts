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

/** 점포 한 곳 (place + store_daily_status). 서버 응답을 화면 글자로 바꾼 것 (api/courses.ts). 시각은 계산하기 쉽게 '0시부터 몇 분'으로 저장 (예: 21시 = 1260) */
export type Store = {
  id: string;
  name: string;
  /** 업종 (바꾸기 후보에서 비슷한 업종을 먼저 보여 줌) */
  category: string | null;
  /** 상인이 입력한 그날 영업 상태. 입력이 없으면 비워 두고 칩을 보여 주지 않음 */
  status?: StoreStatus;
  badges: BadgeType[];
  /** 카드 굵은 줄 */
  menu: string;
  /** 카드 작은 줄: 영업시간 · 휴무일 */
  hours: string;
  /** 아직 확인하지 못한 정보 안내. 모두 확인했으면 없음 */
  caution?: string;
  /** 추천 이유 (trip_plan_item.recommendation_reason) */
  reason: string;
  /** 머무는 시간(분) (trip_plan_item.stay_minutes) */
  stayMin: number;
  /** 그날 여는·닫는 시각 (0시부터 몇 분) */
  openMin: number;
  closeMin: number;
  /** 위치 — 점포 사이 걷는 시간 계산에 씀 */
  lat: number;
  lon: number;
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
  /** 콕 집어 말한 시장 — 예: 양동시장. 이번 코스에만 쓰고 기억하지 않음 */
  market?: string;
  /** '장날'·'5일장'을 말했는지. 이번 코스에만 쓰고 기억하지 않음 */
  marketDay?: boolean;
};

/** 한 시간대 코스의 고정 정보 (점포를 빼거나 바꿔도 그대로) */
export type SlotInfo = {
  /** 첫 점포에 도착하는 시각 */
  startMin: number;
  /** 여는 점포를 못 찾았으면 null */
  market: { name: string; isMarketDay: boolean } | null;
  /** 점포 정보 기준일 */
  baseDate: string | null;
  /** 이 시장에서 추천할 수 있는 점포 전체 (처음 코스 + 바꾸기 후보) */
  pool: Store[];
};

/** 서버가 만들어 준 코스 */
export type CoursePlan = {
  /** 가는 날 — 예: 2026-12-25 */
  travelDate: string;
  courses: Record<CourseSlot, Store[]>;
  slots: Record<CourseSlot, SlotInfo>;
  /** 챗봇이 함께 알려 줄 말 (예: 그날은 장날이 아님) */
  notice: string | null;
};

/** 화면에 보여 줄 방문지: 점포 + 계산된 도착 시각 */
export type CourseStop = {
  store: Store;
  arriveMin: number;
  /** 도착했을 때 이미 닫혀 있음 / 아직 안 열었음 */
  closedOnArrival: boolean;
  notOpenYet: boolean;
};
