// 문장에서 여행 조건 뽑기 (P2-03 '슬롯 추출'의 임시 버전)
// 지금은 정해진 낱말만 찾습니다. AI(LLM) API가 연결되면 이 파일을 서버 호출로 바꿉니다.
import { SLOT_INFO, type CourseSlot, type TripConditions } from "@/features/course/types";

const DAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 요일 찾기: "금요일" · "오늘" · "내일" · "모레" · "주말"(토요일로 봄) */
function findDay(text: string, today: Date): string | undefined {
  const named = text.match(/([일월화수목금토])요일/);
  if (named) return named[1];
  if (text.includes("오늘")) return DAYS[today.getDay()];
  if (text.includes("내일")) return DAYS[(today.getDay() + 1) % 7];
  if (text.includes("모레")) return DAYS[(today.getDay() + 2) % 7];
  if (text.includes("주말")) return "토";
  return undefined;
}

/** 시간대 찾기 — 두 개 이상 말하면 먼저 말한 것 (나머지는 코스 화면의 전환 버튼으로 볼 수 있음) */
function findSlot(text: string): CourseSlot | undefined {
  const found = text.match(/(오전|아침|새벽)|(오후|점심|낮)|(저녁|야시장|밤)/);
  if (!found) return undefined;
  return found[1] ? "morning" : found[2] ? "afternoon" : "evening";
}

/** 도착 거점 찾기 — '1913송정역시장'은 시장 이름이라 도착지로 보지 않음 */
function findHub(text: string): string | undefined {
  const t = text.replace(/(1913\s*)?송정역\s*시장/g, "");
  if (/송정/.test(t)) return "광주송정역";
  if (/유스퀘어|터미널/.test(t)) return "유스퀘어";
  if (/광주역/.test(t)) return "광주역";
  if (/공항/.test(t)) return "광주공항";
  return undefined;
}

/** 시장 찾기 — 지금 코스를 만들 수 있는 대표 시장 4곳 */
function findMarket(text: string): string | undefined {
  if (/송정역\s*시장|1913/.test(text)) return "1913송정역시장";
  if (/대인\s*(야|예술)?\s*시장/.test(text)) return "대인시장";
  if (/양동/.test(text)) return "양동시장";
  if (/말바우/.test(text)) return "말바우시장";
  return undefined;
}

/** 동행 찾기 */
function findParty(text: string): string | undefined {
  const count = text.match(/(\d+)\s*명/);
  if (count) return `${count[1]}명`;
  if (/혼자/.test(text)) return "1명";
  if (/애인|남자친구|여자친구|남친|여친|커플|둘이/.test(text)) return "2명";
  if (/셋이/.test(text)) return "3명";
  if (/넷이/.test(text)) return "4명";
  if (/부모님/.test(text)) return "부모님과";
  if (/가족/.test(text)) return "가족과";
  if (/친구/.test(text)) return "친구와";
  return undefined;
}

/** 문장에서 찾은 조건만 돌려줌 (못 찾은 것은 빠짐 → 앞에서 말한 값이 지워지지 않음) */
export function parseMessage(text: string, today = new Date()): Partial<TripConditions> {
  const found: Partial<TripConditions> = {};
  const hub = findHub(text);
  const day = findDay(text, today);
  const slot = findSlot(text);
  const party = findParty(text);
  if (hub) found.hub = hub;
  if (day) found.day = day;
  if (slot) found.slot = slot;
  if (party) found.party = party;
  // 시장과 장날은 하나를 새로 말하면 앞에서 말한 다른 하나는 지움
  const market = findMarket(text);
  if (market) Object.assign(found, { market, marketDay: false });
  else if (/장날|(5|오)\s*일장/.test(text)) Object.assign(found, { market: undefined, marketDay: true });
  return found;
}

/** 도착 거점·요일·시간대가 모두 있는지 (P2-04) */
export function isComplete(c: Partial<TripConditions>): c is TripConditions {
  return !!(c.hub && c.day && c.slot);
}

/** 빠진 조건을 다시 묻는 말 (P2-04a) */
export function askMissing(c: Partial<TripConditions>): string {
  const questions: string[] = [];
  if (!c.hub) questions.push("어디에 도착하세요? (예: 송정역, 유스퀘어)");
  if (!c.day) questions.push("무슨 요일에 가세요?");
  if (!c.slot) questions.push("오전(9~12시), 오후(14~18시), 저녁(19시~) 중 언제가 좋으세요?");
  return questions.join("\n");
}

/** 새 코스를 시작할 때의 말 — 기억하고 있는 도착지·동행을 먼저 보여 줌 */
export function startNew(c: Partial<TripConditions>): string {
  if (!c.hub) return "새 코스를 만들게요. 어디에 도착해서 언제 가고 싶은지 말해 주세요.";
  const kept = [`${c.hub} 도착`, c.party].filter(Boolean).join(" · ");
  return `앞에서 말한 ${kept} 그대로 새 코스를 만들게요.\n무슨 요일, 어느 시간대가 좋으세요? 도착지나 동행이 바뀌면 함께 말해 주세요.`;
}

/** 알아들은 조건 확인 말풍선. kept = 이번에 말하지 않아 앞에서 가져온 조건 이름 */
export function summarize(c: TripConditions, style: string, kept: string[]): string {
  const { name, hour } = SLOT_INFO[c.slot];
  const parts = [`도착 ${c.hub}`, `${c.day} ${hour}시`, c.party, c.market ?? (c.marketDay ? "장날" : undefined), style].filter(Boolean);
  const keptLine =
    kept.length > 0 ? `\n(${kept.join("·")}${kept.at(-1) === "동행" ? "은" : "는"} 앞에서 말한 그대로예요)` : "";
  return `${parts.join(" · ")}${keptLine}\n이 조건으로 ${name} 코스를 만들게요.`;
}
