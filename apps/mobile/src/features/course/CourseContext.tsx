// 코스 상태 보관함 — 챗봇(SC-05) · 코스 결과(SC-06) · 일정표(SC-10)가 같은 코스를 보게 함
// 지금은 앱 메모리에만 있어서 앱을 다시 켜면 사라집니다. API 연결 때 이 파일 안쪽만 바꾸면 됩니다.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { SAMPLE_COURSE } from "./sampleData";
import { SLOT_INFO, type CourseSlot, type Store, type TripConditions } from "./types";

/** 지금 보고 있는 여행 (trip_plan) — 오전·오후·저녁 코스를 함께 가짐 */
export type Trip = {
  id: number;
  conditions: TripConditions;
  courses: Record<CourseSlot, Store[]>;
  /** 아직 일정에 저장하지 않은 시간대. 새로 만들거나 고치면 들어가고, 저장하면 빠짐 */
  unsaved: CourseSlot[];
};

/** 일정에 저장한 코스 */
export type SavedCourse = { key: string; slot: CourseSlot; trip: Trip };

/** 다른 화면에서 챗봇으로 넘어온 이유: 새 코스 · 대화로 수정 · 장소 추가 · 바꿀 곳 찾기 */
export type ChatIntent = "new" | "edit" | "add" | "find";

type CourseState = {
  trip: Trip | null;
  saved: SavedCourse[];
  /**
   * 지금까지 알아들은 여행 조건.
   * 코스를 만든 뒤에도 도착지(hub)와 동행(party)은 지우지 않고 다음 코스에 이어서 씀
   */
  known: Partial<TripConditions>;
  setKnown: (known: Partial<TripConditions>) => void;
  /** 챗봇이 아직 처리하지 않은 요청 */
  chatIntent: ChatIntent | null;
  createTrip: (conditions: TripConditions) => void;
  updateCourse: (slot: CourseSlot, stores: Store[]) => void;
  /** 고른 시간대들을 일정에 저장 */
  saveCourse: (slots: CourseSlot[]) => void;
  openSaved: (item: SavedCourse) => void;
  setChatIntent: (intent: ChatIntent | null) => void;
};

/** 코스 이름 — 예: 금요일 저녁 코스 */
export function courseTitle(trip: Trip, slot: CourseSlot): string {
  return `${trip.conditions.day}요일 ${SLOT_INFO[slot].name} 코스`;
}

const CourseContext = createContext<CourseState | null>(null);

export function CourseProvider({ children }: { children: ReactNode }) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [saved, setSaved] = useState<SavedCourse[]>([]);
  const [known, setKnown] = useState<Partial<TripConditions>>({});
  const [chatIntent, setChatIntent] = useState<ChatIntent | null>(null);

  // 새 코스 만들기 (지금은 항상 예시 코스)
  const createTrip = useCallback((conditions: TripConditions) => {
    setTrip({ id: Date.now(), conditions, courses: { ...SAMPLE_COURSE }, unsaved: [conditions.slot] });
    // 요일·시간대는 코스마다 다르니 비우고, 도착지·동행은 다음 코스를 위해 기억함
    setKnown({ hub: conditions.hub, party: conditions.party });
  }, []);

  // 빼기·바꾸기·▲▼ 결과 반영 → 다시 '저장 안 됨' 상태가 됨
  const updateCourse = useCallback((slot: CourseSlot, stores: Store[]) => {
    setTrip((t) =>
      t ? { ...t, courses: { ...t.courses, [slot]: stores }, unsaved: [...new Set([...t.unsaved, slot])] } : t,
    );
  }, []);

  // 일정에 저장 — 같은 코스를 다시 저장하면 새로 추가하지 않고 덮어씀
  const saveCourse = useCallback(
    (slots: CourseSlot[]) => {
      if (!trip) return;
      const next = { ...trip, unsaved: trip.unsaved.filter((s) => !slots.includes(s)) };
      const items = slots.map((slot) => ({ key: `${trip.id}-${slot}`, slot, trip: next }));
      const keys = items.map((i) => i.key);
      setTrip(next);
      setSaved((list) => [...items, ...list.filter((s) => !keys.includes(s.key))]);
    },
    [trip],
  );

  // 저장한 코스 열기 — 같은 여행의 다른 시간대도 마지막으로 저장한 내용으로 맞춤
  const openSaved = useCallback(
    (item: SavedCourse) => {
      const courses = { ...item.trip.courses };
      for (const s of saved) if (s.trip.id === item.trip.id) courses[s.slot] = s.trip.courses[s.slot];
      setTrip({ ...item.trip, courses, unsaved: [] });
    },
    [saved],
  );

  const value = useMemo(
    () => ({
      trip,
      saved,
      known,
      setKnown,
      chatIntent,
      createTrip,
      updateCourse,
      saveCourse,
      openSaved,
      setChatIntent,
    }),
    [trip, saved, known, chatIntent, createTrip, updateCourse, saveCourse, openSaved],
  );
  return <CourseContext.Provider value={value}>{children}</CourseContext.Provider>;
}

export function useCourse(): CourseState {
  const value = useContext(CourseContext);
  if (!value) throw new Error("useCourse는 CourseProvider 안에서만 쓸 수 있어요.");
  return value;
}
