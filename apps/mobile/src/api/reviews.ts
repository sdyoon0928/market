// 인증 리뷰 API — 서버의 schemas.py MyVisit · ReviewIn
import { hasToken, requestAsMe } from "./guest";

export type MyVisit = {
  place_name: string;
  market_name: string | null;
  visited_at: string;
  reviewed: boolean;
};

/** 개선 요청 종류 (Figma SC-19) */
export const IMPROVE_CATEGORIES = ["결제 수단", "가격 표시", "위생·청결", "안내·친절", "기타"] as const;
export type ImproveCategory = (typeof IMPROVE_CATEGORIES)[number];

export type ReviewInput = {
  place_id: string;
  rating: number;
  content: string;
  improvement: { category: ImproveCategory; content: string } | null;
};

/** 24시간 안에 이 점포를 인증한 기록. 없으면 null */
export const getMyVisit = async (placeId: string): Promise<MyVisit | null> =>
  // 한 번도 인증하지 않은 휴대폰이면 서버에 묻지 않음 (필요 없는 임시 계정을 만들지 않게)
  (await hasToken()) ? requestAsMe<MyVisit | null>(`/places/${encodeURIComponent(placeId)}/my-visit`) : null;

export const postReview = (review: ReviewInput) => requestAsMe<{ review_id: string }>("/reviews", review);
