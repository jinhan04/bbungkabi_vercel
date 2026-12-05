"use client";

import { useClient } from "@/lib/client";
import { Home } from "@/components/Home";
import { Lobby } from "@/components/Lobby";
import { Table } from "@/components/Table";
import { FinalResult } from "@/components/Results";

/** 한 페이지 안에서 서버 상태에 따라 화면을 바꿉니다: 홈 → 대기실 → 게임 → 최종 결과 */
export default function Page() {
  const { view } = useClient();
  if (!view) return <Home />;
  if (view.status === "waiting" || !view.game) return <Lobby view={view} />;
  if (view.status === "finished") return <FinalResult view={view} />;
  return <Table view={view} />;
}
