// ⚠️ 예시 데이터 — 점포 이름·메뉴·시간은 모두 가상입니다 (Figma SC-06 예시와 같은 값).
// 오전·오후 코스와 후보 점포의 마감 시각은 Figma에 없어서 시연용으로 새로 정했습니다.
// API가 준비되면 이 파일 대신 서버 응답(trip_plan · trip_plan_item)을 쓰면 됩니다.
import type { CourseSlot, Store } from "./types";

/** 시:분 → 0시부터 몇 분 */
const at = (hour: number, minute = 0) => hour * 60 + minute;

export const SAMPLE_MARKET = "대인시장";
export const SAMPLE_BASE_DATE = "2026-11-24"; // 데이터 기준일

/** 첫 점포에 도착하는 시각 */
export const START_MIN: Record<CourseSlot, number> = { morning: at(9, 20), afternoon: at(14, 20), evening: at(19, 20) };

/** 시장 안에서 점포 사이를 걷는 시간(분) — 예시라서 모두 같게 둠 */
export const WALK_MIN = 5;

/** 처음 추천되는 코스 */
export const SAMPLE_COURSE: Record<CourseSlot, Store[]> = {
  morning: [
    {
      id: "fish",
      name: "새벽 생선가게",
      status: "open",
      badges: ["방문 인증"],
      menu: "대표 메뉴 제철 생선 · 1만 원대 · 카드·온누리",
      hours: "평소 05:00–15:00 · 대인시장 1동",
      summary: "제철 생선 · 1만 원대 · 도보 2분",
      reason: "오전에 물건이 가장 많아요",
      stayMin: 30,
      closeMin: at(15),
    },
    {
      id: "sidedish",
      name: "엄마손 반찬",
      status: "open",
      badges: [],
      menu: "대표 메뉴 나물 모둠 · 5천 원 · 카드·온누리",
      hours: "평소 07:00–18:00 · 대인시장 2동",
      summary: "나물 모둠 · 5천 원 · 도보 3분",
      reason: "조금씩 담아 가기 좋아요",
      stayMin: 25,
      closeMin: at(18),
    },
    {
      id: "breakfast",
      name: "장터 콩나물국밥",
      status: "open",
      badges: [],
      menu: "대표 메뉴 콩나물국밥 · 7천 원 · 카드·현금",
      hours: "평소 06:00–14:00 · 대인시장 3동",
      summary: "콩나물국밥 · 7천 원 · 도보 2분",
      reason: "장보고 나서 먹는 아침 한 끼",
      stayMin: 40,
      closeMin: at(14),
    },
  ],
  evening: [
    {
      id: "sunja",
      name: "순자네 전집",
      status: "open",
      badges: ["방문 인증"],
      menu: "대표 메뉴 모둠전 · 1만 원 · 카드·온누리",
      hours: "평소 07:00–21:00 · 대인시장 2동",
      summary: "모둠전 · 1만 원 · 도보 2분",
      reason: '인증 리뷰 "전이 바삭하고 양 많아요" · 오늘 21시까지 영업',
      stayMin: 45,
      closeMin: at(21),
    },
    {
      id: "skewer",
      name: "대인 야시장 꼬치집",
      status: "late",
      badges: ["장날"],
      menu: "대표 메뉴 닭꼬치 · 4천 원 · 카드·현금",
      hours: "평소 18:00–22:00 · 대인 야시장 거리",
      summary: "닭꼬치 · 4천 원 · 도보 3분",
      reason: "야시장 금·토 운영 · 오늘 늦게까지 한다고 상인이 입력",
      stayMin: 40,
      closeMin: at(23),
    },
  ],
  afternoon: [
    {
      id: "ricecake",
      name: "골목 떡방앗간",
      status: "open",
      badges: ["방문 인증"],
      menu: "대표 메뉴 인절미 · 5천 원 · 카드·온누리",
      hours: "평소 08:00–18:00 · 대인시장 1동",
      summary: "인절미 · 5천 원 · 도보 2분",
      reason: "선물용으로 포장하기 좋아요",
      stayMin: 25,
      closeMin: at(18),
    },
    {
      id: "noodle",
      name: "시장 손칼국수",
      status: "early",
      badges: [],
      menu: "대표 메뉴 바지락칼국수 · 8천 원 · 카드",
      hours: "평소 09:00–18:00 · 대인시장 2동",
      summary: "바지락칼국수 · 8천 원 · 도보 3분",
      reason: "오늘 15시 30분까지 한다고 상인이 입력",
      stayMin: 45,
      closeMin: at(15, 30),
    },
    {
      id: "sikhye",
      name: "할머니 식혜집",
      status: "open",
      badges: [],
      menu: "대표 메뉴 식혜 · 3천 원 · 현금·온누리",
      hours: "평소 09:00–18:00 · 대인시장 3동",
      summary: "식혜 · 3천 원 · 도보 2분",
      reason: "걷다가 쉬어 가기 좋은 곳",
      stayMin: 20,
      closeMin: at(18),
    },
  ],
};

/** [바꾸기] 후보 (지금은 고정 목록, 나중에는 pgvector 유사 검색 결과) */
export const SAMPLE_CANDIDATES: Record<CourseSlot, Store[]> = {
  morning: [
    {
      id: "tofu",
      name: "할아버지 손두부",
      status: "open",
      badges: [],
      menu: "대표 메뉴 손두부 · 4천 원 · 현금·온누리",
      hours: "평소 06:00–13:00 · 대인시장",
      summary: "손두부 · 4천 원 · 도보 2분",
      reason: "아침에 만든 두부를 바로 살 수 있어요",
      stayMin: 15,
      closeMin: at(13),
    },
    {
      id: "fruit",
      name: "햇살 과일",
      status: "open",
      badges: [],
      menu: "대표 메뉴 제철 과일 · 1만 원대 · 카드",
      hours: "평소 07:00–18:00 · 대인시장",
      summary: "제철 과일 · 1만 원대 · 도보 4분",
      reason: "숙소에서 먹을 과일을 사기 좋아요",
      stayMin: 20,
      closeMin: at(18),
    },
  ],
  evening: [
    {
      id: "nokdu",
      name: "할매 녹두전",
      status: "open",
      badges: [],
      menu: "대표 메뉴 녹두전 · 1만 원대 · 카드",
      hours: "평소 10:00–21:00 · 대인시장",
      summary: "녹두전·모둠전 · 1만 원대 · 도보 2분",
      reason: '인증 리뷰 "녹두전이 두툼해요" 많음',
      stayMin: 45,
      closeMin: at(21),
    },
    {
      id: "bindae",
      name: "대인 빈대떡",
      status: "late",
      badges: [],
      menu: "대표 메뉴 빈대떡 · 1만 원대 · 카드",
      hours: "평소 11:00–21:00 · 대인시장",
      summary: "빈대떡·막걸리 · 1만 원대 · 도보 4분",
      reason: "오늘 22시까지 한다고 상인이 입력",
      stayMin: 45,
      closeMin: at(22),
    },
    {
      id: "gukbap",
      name: "시장 국밥집",
      status: "open",
      badges: [],
      menu: "대표 메뉴 국밥 · 9천 원 · 카드·현금",
      hours: "평소 06:00–20:00 · 대인시장",
      summary: "국밥 · 9천 원 · 도보 3분",
      reason: "저녁 식사 대신 가볍게",
      stayMin: 35,
      closeMin: at(20),
    },
  ],
  afternoon: [
    {
      id: "hotteok",
      name: "모퉁이 호떡",
      status: "open",
      badges: [],
      menu: "대표 메뉴 씨앗호떡 · 2천 원 · 현금",
      hours: "평소 10:00–18:00 · 대인시장",
      summary: "씨앗호떡 · 2천 원 · 도보 2분",
      reason: "걸으면서 먹기 좋아요",
      stayMin: 15,
      closeMin: at(18),
    },
    {
      id: "tea",
      name: "시장 찻집",
      status: "open",
      badges: [],
      menu: "대표 메뉴 쌍화차 · 6천 원 · 카드",
      hours: "평소 10:00–19:00 · 대인시장",
      summary: "쌍화차 · 6천 원 · 도보 4분",
      reason: "앉아서 쉬어 가기 좋아요",
      stayMin: 40,
      closeMin: at(19),
    },
  ],
};
