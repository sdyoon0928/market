// 코스 계산 규칙 (Figma 프로세스 플로우 P9) — 화면과 떼어 놓아서 나중에 서버 계산으로 바꾸기 쉬움
import type { CourseStop, SlotInfo, Store } from "./types";

/** 1160 → "19:20" */
export function formatTime(min: number): string {
  const h = Math.floor(min / 60) % 24;
  return `${String(h).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** "2026-12-25" → "12월 25일(금)" */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}월 ${d}일(${"일월화수목금토"[new Date(y, m - 1, d).getDay()]})`;
}

/**
 * 점포 사이 걷는 시간(분). 골목을 돌아가는 것을 생각해 직선거리의 1.3배, 1분에 67m, 최소 2분
 * 서버의 services/course.py walk_min과 같은 계산
 */
export function walkMin(a: Store, b: Store): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  const meters = 2 * 6_371_000 * Math.asin(Math.sqrt(h));
  return Math.max(2, Math.ceil((meters * 1.3) / 67));
}

/**
 * 도착 시각 다시 계산 (P9-10, FR-033)
 * 다음 도착 = 앞 점포 도착 + 머무는 시간 + 걷는 시간. 도착했을 때 닫혀 있으면 표시(P9-11)
 */
export function buildStops(startMin: number, stores: Store[]): CourseStop[] {
  let clock = startMin;
  return stores.map((store, i) => {
    if (i > 0) clock += stores[i - 1].stayMin + walkMin(stores[i - 1], store);
    return {
      store,
      arriveMin: clock,
      closedOnArrival: clock >= store.closeMin,
      notOpenYet: clock < store.openMin,
    };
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

/**
 * 바꾸기 후보 최대 3곳 (P9-05~07): 코스에 이미 있는 곳과, 머무는 동안 열려 있지 않은 곳은 뺌
 * 같은 업종을 먼저, 그다음 가까운 순서로 보여 줌 (나중에는 pgvector 유사 검색으로 바꿈)
 */
export function findCandidates(pool: SlotInfo["pool"], stores: Store[], target: CourseStop): Store[] {
  const inCourse = new Set(stores.map((s) => s.id));
  const { store: old, arriveMin } = target;
  const otherKind = (s: Store) => (s.category && s.category === old.category ? 0 : 1);
  return pool
    .filter((s) => !inCourse.has(s.id) && s.openMin <= arriveMin && arriveMin + s.stayMin <= s.closeMin)
    .sort((a, b) => otherKind(a) - otherKind(b) || walkMin(old, a) - walkMin(old, b))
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
