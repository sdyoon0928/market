// 코스 계산 규칙 (Figma 프로세스 플로우 P9) — 화면과 떼어 놓아서 나중에 서버 계산으로 바꾸기 쉬움
import { SAMPLE_CANDIDATES, SAMPLE_COURSE, START_MIN, WALK_MIN } from "./sampleData";
import type { CourseSlot, CourseStop, Store } from "./types";

/** 1160 → "19:20" */
export function formatTime(min: number): string {
  const h = Math.floor(min / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/**
 * 도착 시각 다시 계산 (P9-10, FR-033)
 * 다음 도착 = 앞 점포 도착 + 머무는 시간 + 걷는 시간. 도착했을 때 이미 닫혀 있으면 표시(P9-11)
 */
export function buildStops(slot: CourseSlot, stores: Store[]): CourseStop[] {
  let clock = START_MIN[slot];
  return stores.map((store) => {
    const arriveMin = clock;
    clock += store.stayMin + WALK_MIN;
    return { store, arriveMin, closedOnArrival: arriveMin >= store.closeMin };
  });
}

/** 순서 바꾸기 (P9-09, FR-094): index 번째 점포를 한 칸 위(-1) 또는 아래(+1)로 */
export function moveStore(stores: Store[], index: number, step: -1 | 1): Store[] {
  const target = index + step;
  if (target < 0 || target >= stores.length) return stores;
  const next = [...stores];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** 바꾸기 후보 최대 3곳 (P9-05~07): 코스에 이미 있는 곳, 오늘 쉬는 곳, 도착 시각에 닫는 곳은 뺌 */
export function findCandidates(slot: CourseSlot, stores: Store[], arriveMin: number): Store[] {
  const inCourse = new Set(stores.map((s) => s.id));
  return [...SAMPLE_CANDIDATES[slot], ...SAMPLE_COURSE[slot]]
    .filter((s) => !inCourse.has(s.id) && s.status !== "off" && s.closeMin > arriveMin)
    .slice(0, 3);
}

/** 받침에 맞는 조사 붙이기 — "전집" + 을/를 → "전집을" */
export function josa(word: string, kind: "을/를" | "이/가" | "으로/로"): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const final = code >= 0 && code <= 11171 ? code % 28 : 0; // 0 = 받침 없음, 8 = ㄹ 받침
  const [withFinal, without] = kind.split("/");
  // '으로/로'는 ㄹ 받침일 때도 '로' (예: 서울로)
  const useFinal = kind === "으로/로" ? final !== 0 && final !== 8 : final !== 0;
  return word + (useFinal ? withFinal : without);
}
