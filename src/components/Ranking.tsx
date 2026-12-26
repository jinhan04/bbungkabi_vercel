"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Trophy } from "lucide-react";
import { useClient } from "@/lib/client";
import type { RankingRow } from "@shared/protocol";
import { Avatar, Button, Modal } from "./ui";
import { TierBadge } from "./Profile";

/** 점수 랭킹 (상위 50명) */
export function RankingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { send, record } = useClient();
  const [rows, setRows] = useState<RankingRow[] | "loading" | "failed">("loading");
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    setRows("loading");
    void send("ranking:get").then((r) => {
      if (!stale) setRows(r.ok ? (r.ranking as RankingRow[]) : "failed");
    });
    return () => {
      stale = true;
    };
  }, [open, tries, send]);

  const list = Array.isArray(rows) ? rows : [];
  return (
    <Modal open={open} onClose={onClose} title={<><Trophy size={22} className="text-gold-dark" aria-hidden /> 랭킹</>}>
      <div className="pb-4">
        {rows === "loading" && <p className="py-10 text-center font-bold text-ink/60">랭킹을 불러오는 중...</p>}
        {rows === "failed" && (
          <div className="py-8 text-center">
            <p className="mb-3 font-bold text-ink/60">랭킹을 불러오지 못했어요.</p>
            <Button variant="secondary" onClick={() => setTries(tries + 1)}>
              다시 불러오기
            </Button>
          </div>
        )}
        {Array.isArray(rows) && list.length === 0 && (
          <p className="py-10 text-center font-bold text-ink/60">아직 랭킹에 오른 사람이 없어요. 첫 번째가 되어 보세요!</p>
        )}
        <ol className="space-y-2">
          {list.map((r, i) => (
            <li key={i} className={clsx("flex items-center gap-3 rounded-2xl bg-white px-3 min-h-14", r.me && "ring-2 ring-inset ring-felt")}>
              <span className={clsx("w-8 text-center font-black tabular-nums shrink-0", r.rank <= 3 && "text-lg text-gold-dark")}>{r.rank}</span>
              <Avatar emoji={r.emoji} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="font-black truncate">
                  {r.nickname}
                  {r.me && <span className="text-xs text-felt"> (나)</span>}
                </p>
                <p className="text-xs text-ink/50 tabular-nums">
                  {r.games}판 · 1등 {r.wins}번
                </p>
              </div>
              <TierBadge rating={r.rating} />
              <span className="w-12 text-right text-lg font-black tabular-nums">{r.rating}</span>
            </li>
          ))}
        </ol>
        {list.length > 0 && record?.rank && !list.some((r) => r.me) && (
          <p className="mt-3 rounded-2xl bg-felt/10 py-3 text-center font-black tabular-nums">
            내 순위 {record.rank}위 · {record.rating}점
          </p>
        )}
        <p className="mt-4 text-center text-xs text-ink/60">카카오로 로그인한 사람 2명 이상, 3라운드 이상인 판만 반영돼요.</p>
      </div>
    </Modal>
  );
}
