// 예전 '여행 조건' 주소(/planner) — 챗봇 SC-05로 대체되어 챗봇으로 보냄. 더 쓰지 않으면 지워도 됨
import { Redirect } from "expo-router";

export default function PlannerRedirect() {
  return <Redirect href="/chat" />;
}
