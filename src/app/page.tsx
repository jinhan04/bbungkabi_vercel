"use client";

import { useEffect, useState } from "react";
import { useClient } from "@/lib/client";
import { Home } from "@/components/Home";
import { Lobby } from "@/components/Lobby";
import { Table } from "@/components/Table";
import { FinalResult } from "@/components/Results";

/** 한 페이지 안에서 서버 상태에 따라 화면을 바꿉니다: 홈 → 대기실 → 게임 → 최종 결과 */
export default function Page() {
  const { view } = useClient();
  // 마지막 라운드도 결과 창을 먼저 보고, 버튼을 누르면 최종 순위로 넘어감
  const [showFinal, setShowFinal] = useState(false);
  const status = view?.status;
  useEffect(() => {
    if (status !== "finished") setShowFinal(false);
  }, [status]);

  if (!view) return <Home />;
  if (view.status === "waiting" || !view.game) return <Lobby view={view} />;
  const played = view.me in view.game.handCounts; // 게임이 끝난 뒤 들어온 사람은 바로 최종 순위
  if (view.status === "finished" && (showFinal || !played)) return <FinalResult view={view} />;
  return <Table view={view} onShowFinal={() => setShowFinal(true)} />;
}
