// 코스 추천 API — 서버 응답(schemas.py CourseResponse)을 화면에서 쓰는 모양으로 바꿈
import type { StoreStatus } from "@/components";
import { formatTime } from "@/features/course/logic";
import type { CoursePlan, CourseSlot, SlotInfo, Store, TripConditions } from "@/features/course/types";
import { request } from "./client";

type ApiStore = {
  place_id: string;
  name: string;
  category: string | null;
  latitude: number;
  longitude: number;
  menus: { name: string; price: number | null; estimated: boolean }[];
  payment_methods: string[];
  open_min: number;
  close_min: number;
  hours_checked: boolean;
  location_checked: boolean;
  closed_days: string | null;
  daily_status: "NORMAL" | "EARLY_CLOSE" | "LATE_OPEN" | null;
  stay_min: number;
  reason: string;
};

type ApiCourse = {
  slot: "MORNING" | "AFTERNOON" | "EVENING";
  start_min: number;
  market: { name: string; is_market_day: boolean } | null;
  stores: ApiStore[];
  candidates: ApiStore[];
  base_date: string | null;
};

type ApiResponse = { travel_date: string; courses: ApiCourse[]; notice: string | null };

const STATUS: Record<NonNullable<ApiStore["daily_status"]>, StoreStatus> = {
  NORMAL: "open",
  EARLY_CLOSE: "early",
  LATE_OPEN: "late",
};

/** 점포 한 곳을 카드 글자로. 확인하지 않은 정보는 확인한 것처럼 보이지 않게 표시함 */
function toStore(s: ApiStore, isMarketDay: boolean): Store {
  const menus = s.menus
    .slice(0, 2)
    .map((m) => `${m.name}${m.price ? ` ${m.price.toLocaleString("ko-KR")}원` : ""}${m.estimated ? "(추정)" : ""}`);
  const unchecked = [
    s.hours_checked ? null : "영업시간",
    s.menus.some((m) => m.estimated) ? "메뉴" : null,
    s.location_checked ? null : "시장 안 위치",
  ].filter(Boolean);
  return {
    id: s.place_id,
    name: s.name,
    category: s.category,
    status: s.daily_status ? STATUS[s.daily_status] : undefined,
    badges: isMarketDay ? ["장날"] : [],
    menu: [menus.length ? `대표 메뉴 ${menus.join(", ")}` : null, ...s.payment_methods].filter(Boolean).join(" · "),
    hours: [
      `${s.hours_checked ? "영업" : "시장 공통"} ${formatTime(s.open_min)}–${formatTime(s.close_min)}`,
      s.closed_days && `휴무 ${s.closed_days}`,
    ]
      .filter(Boolean)
      .join(" · ")
      .replace("휴무 연중무휴", "연중무휴"),
    caution: unchecked.length ? `방문 전 확인 필요: ${unchecked.join("·")}` : undefined,
    reason: s.reason,
    stayMin: s.stay_min,
    openMin: s.open_min,
    closeMin: s.close_min,
    lat: s.latitude,
    lon: s.longitude,
  };
}

/** 여행 조건으로 오전·오후·저녁 코스를 만들어 달라고 요청 */
export async function recommendCourse(c: TripConditions): Promise<CoursePlan> {
  const res = await request<ApiResponse>("/courses/recommend", {
    hub: c.hub,
    weekday: c.day,
    slot: c.slot.toUpperCase(),
    market_name: c.market ?? null,
    market_day: !!c.marketDay,
  });
  const courses = {} as Record<CourseSlot, Store[]>;
  const slots = {} as Record<CourseSlot, SlotInfo>;
  for (const course of res.courses) {
    const slot = course.slot.toLowerCase() as CourseSlot;
    const isMarketDay = !!course.market?.is_market_day;
    const stores = course.stores.map((s) => toStore(s, isMarketDay));
    courses[slot] = stores;
    slots[slot] = {
      startMin: course.start_min,
      market: course.market && { name: course.market.name, isMarketDay },
      baseDate: course.base_date,
      pool: [...stores, ...course.candidates.map((s) => toStore(s, isMarketDay))],
    };
  }
  return { travelDate: res.travel_date, courses, slots, notice: res.notice };
}
