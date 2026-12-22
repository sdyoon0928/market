// 임시 여행자 — 로그인 화면(SC-01)을 만들기 전까지, 이 휴대폰을 구별하는 비밀 토큰
// 휴대폰에서는 암호화된 저장소(SecureStore)에, 웹에서는 localStorage에 보관함
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { ApiError, request } from "./client";

const KEY = "guest_token";

async function read(): Promise<string | null> {
  try {
    return Platform.OS === "web" ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
  } catch {
    return null; // 저장소를 못 쓰면 새로 만듦
  }
}

async function write(token: string): Promise<void> {
  try {
    if (Platform.OS === "web") localStorage.setItem(KEY, token);
    else await SecureStore.setItemAsync(KEY, token);
  } catch {
    // 저장하지 못해도 이번 요청은 계속함
  }
}

/** 새 임시 여행자를 만들고 토큰을 보관 */
async function create(): Promise<string> {
  const { token } = await request<{ token: string }>("/auth/guest", {});
  await write(token);
  return token;
}

/** 이 휴대폰에서 인증을 한 번이라도 했는지 (토큰이 있는지) */
export const hasToken = async () => (await read()) !== null;

/** 내 토큰을 붙여 요청. 처음이면 임시 여행자를 만들고, 서버가 토큰을 모르면(DB를 새로 만든 경우) 한 번만 다시 만듦 */
export async function requestAsMe<T>(path: string, body?: unknown): Promise<T> {
  const token = (await read()) ?? (await create());
  try {
    return await request<T>(path, body, token);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return request<T>(path, body, await create());
    throw e;
  }
}
