"use client";

import { useState } from "react";
import clsx from "clsx";
import { Coins, UserRound } from "lucide-react";
import { useClient } from "@/lib/client";
import type { MyProfile } from "@shared/protocol";
import { FREE_CHARACTERS, SHOP, tierOf } from "@shared/progress";
import { Avatar, Button, Modal } from "./ui";

export function TierBadge({ rating }: { rating: number }) {
  const tier = tierOf(rating);
  return <span className={clsx("rounded-full px-2.5 py-0.5 text-xs font-black shrink-0", tier.className)}>{tier.name}</span>;
}

export function RatingChange({ value }: { value: number }) {
  return (
    <span className={clsx("text-sm font-black tabular-nums", value > 0 ? "text-felt" : value < 0 ? "text-rose-700" : "text-ink/50")}>
      {value > 0 ? `+${value}` : value}
    </span>
  );
}

/** 내 프로필: 점수, 전적, 코인, 캐릭터 */
export function ProfileModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { profile, record } = useClient();
  return (
    <Modal open={open} onClose={onClose} title={<><UserRound size={22} className="text-felt" aria-hidden /> 내 프로필</>}>
      {!profile || !record ? (
        <p className="py-10 text-center font-bold text-ink/60">프로필을 불러오는 중...</p>
      ) : (
        <div className="space-y-5 pb-4">
          <div className="flex items-center gap-3">
            <Avatar emoji={profile.emoji} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-xl font-black truncate">{profile.nickname}</p>
              <p className="mt-1 flex items-center gap-2 font-black tabular-nums">
                <TierBadge rating={record.rating} /> {record.rating}점
              </p>
            </div>
            <p className="inline-flex items-center gap-1 rounded-full bg-gold/25 px-3 py-1.5 font-black tabular-nums shrink-0">
              <Coins size={18} className="text-gold-dark" aria-label="코인" /> {record.coins.toLocaleString()}
            </p>
          </div>

          <dl className="grid grid-cols-4 gap-2 text-center">
            <Stat label="랭킹" value={record.rank ? `${record.rank}위` : "-"} />
            <Stat label="판" value={record.games} />
            <Stat label="1등" value={record.wins} />
            <Stat label="승률" value={record.games ? `${Math.round((record.wins / record.games) * 100)}%` : "-"} />
          </dl>

          <Characters record={record} />

          <section>
            <h3 className="font-black mb-2">최근 게임</h3>
            {record.recent.length === 0 ? (
              <p className="rounded-2xl bg-white p-4 text-center text-sm font-bold text-ink/60">아직 끝낸 게임이 없어요.</p>
            ) : (
              <ul className="rounded-2xl bg-white divide-y divide-ink/5">
                {record.recent.map((g) => (
                  <li key={g.at} className="flex items-center gap-3 px-4 min-h-12 text-sm">
                    <span className="font-black">
                      {g.rank}등 <span className="font-bold text-ink/50">/ {g.playerCount}명</span>
                    </span>
                    <span className="text-ink/50">{new Date(g.at).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })}</span>
                    <span className="ml-auto">{g.rated ? <RatingChange value={g.ratingChange} /> : <span className="text-xs text-ink/50">점수 없음</span>}</span>
                    <span className="w-14 inline-flex items-center justify-end gap-1 font-bold tabular-nums">
                      <Coins size={14} className="text-gold-dark" aria-label="코인" /> {g.coins}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Modal>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-white py-2.5 flex flex-col-reverse">
      <dt className="text-xs font-bold text-ink/50">{label}</dt>
      <dd className="text-lg font-black tabular-nums">{value}</dd>
    </div>
  );
}

/** 캐릭터 고르기 + 코인으로 사기. 새 캐릭터는 한 번 눌러 고르고, 아래 버튼으로 확인한 뒤에 삼 */
function Characters({ record }: { record: MyProfile }) {
  const { profile, saveProfile, send, setRecord, toast } = useClient();
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const item = SHOP.find((s) => s.emoji === picked);

  const wear = (emoji: string) => saveProfile({ ...profile!, emoji });

  const buy = async () => {
    if (!item) return;
    setBusy(true);
    const r = await send("profile:buy", { emoji: item.emoji });
    setBusy(false);
    if (!r.ok) return;
    setRecord(r.profile as MyProfile);
    setPicked(null);
    wear(item.emoji);
    toast(`${item.name} 캐릭터를 샀어요!`, "hot");
  };

  return (
    <section>
      <h3 className="font-black mb-2">캐릭터</h3>
      <div className="grid grid-cols-6 gap-1.5">
        {[...FREE_CHARACTERS, ...SHOP.map((s) => s.emoji)].map((e) => {
          const shop = SHOP.find((s) => s.emoji === e);
          const locked = !!shop && !record.characters.includes(e);
          const on = profile!.emoji === e;
          return (
            <button
              key={e}
              onClick={() => {
                setPicked(locked ? e : null);
                if (!locked) wear(e);
              }}
              aria-pressed={on}
              aria-label={locked ? `${shop.name}, ${shop.price}코인` : undefined}
              className={clsx(
                "min-h-14 rounded-xl bg-white flex flex-col items-center justify-center text-2xl transition",
                on && "ring-2 ring-felt bg-felt/10",
                picked === e && "ring-2 ring-gold bg-gold/25",
              )}
            >
              <span className={clsx("leading-tight", locked && "opacity-60")}>{e}</span>
              {locked && <span className="text-xs font-black tabular-nums text-gold-dark">{shop.price.toLocaleString()}</span>}
            </button>
          );
        })}
      </div>
      {item && (
        <Button variant="gold" className="mt-3 w-full" disabled={busy || record.coins < item.price} onClick={buy}>
          <Coins size={18} aria-hidden />
          {record.coins < item.price
            ? `${(item.price - record.coins).toLocaleString()}코인 더 모으면 ${item.name}`
            : `${item.name} 사기 (${item.price.toLocaleString()}코인)`}
        </Button>
      )}
    </section>
  );
}
