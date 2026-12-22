// 서버(FastAPI)와 통신하는 공통 부분
import Constants from "expo-constants";

/**
 * 서버 주소 정하기
 * 1. .env의 EXPO_PUBLIC_API_URL이 있으면 그 주소
 * 2. 휴대폰(Expo Go)이면 앱을 보내 준 노트북의 주소 (예: 192.168.0.10) — localhost는 휴대폰 자신을 뜻해서 못 씀
 * 3. 웹이면 localhost
 */
const devHost = Constants.expoConfig?.hostUri?.split(":")[0];
const API_URL = process.env.EXPO_PUBLIC_API_URL ?? `http://${devHost || "localhost"}:8000`;

const TIMEOUT_MS = 15_000; // 이 시간 안에 답이 없으면 실패로 봄

/** 서버가 답은 했지만 오류인 경우 (예: 404 = 없는 점포) */
export class ApiError extends Error {
  /** detail = 서버가 보낸 안내 문장 (없을 수도 있음) */
  constructor(
    public status: number,
    public detail?: string,
  ) {
    super(`서버 오류 ${status}`);
  }
}

/** 서버 요청. body가 있으면 POST, token이 있으면 누구인지 함께 보냄. 연결이 안 되거나 오류 응답이면 Error를 던짐 */
export async function request<T>(path: string, body?: unknown, token?: string): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${API_URL}/api/v1${path}`, {
      signal: abort.signal,
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(body === undefined ? null : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : null),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      const answer = await response.json().catch(() => null);
      throw new ApiError(response.status, typeof answer?.detail === "string" ? answer.detail : undefined);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export type MarketSummary = {
  market_id: string;
  name: string;
  market_type: string | null;
  open_cycle: string | null;
  road_address: string | null;
  latitude: string;
  longitude: string;
  item_categories: string | null;
};

export const getMarkets = () => request<MarketSummary[]>("/markets");
