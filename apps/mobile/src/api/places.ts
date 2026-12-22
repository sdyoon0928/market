// 점포 상세 API — 서버 응답(schemas.py PlaceDetail)
import type { ApiDailyStatus, ApiMenu } from "@/features/store/format";
import { request } from "./client";

export type PlaceDetail = {
  place_id: string;
  name: string;
  market_name: string | null;
  category: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  phone: string | null;
  image_url: string | null;
  map_url: string | null;
  menus: ApiMenu[];
  payment_methods: string[];
  open_min: number | null;
  close_min: number | null;
  hours_checked: boolean;
  location_checked: boolean;
  closed_days: string | null;
  closed_today: boolean;
  parcel_ok: boolean;
  today: { status: ApiDailyStatus; close_min: number | null; updated_at: string } | null;
  notice: { content: string; starts_at: string; ends_at: string } | null;
  review_count: number;
  review_average: number | null;
  recent_reviews: string[];
  base_date: string | null;
};

export const getPlace = (id: string) => request<PlaceDetail>(`/places/${encodeURIComponent(id)}`);
