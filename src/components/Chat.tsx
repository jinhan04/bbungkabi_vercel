"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useClient } from "@/lib/client";

export function Chat({ dark, className }: { dark?: boolean; className?: string }) {
  const { chat, send, view } = useClient();
  const [text, setText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [chat.length]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const r = await send("chat:send", { text });
    if (r.ok) setText("");
  };

  return (
    <div className={clsx("flex flex-col min-h-0", className)}>
      <div ref={listRef} className="flex-1 overflow-y-auto space-y-1 text-sm p-2">
        {chat.length === 0 && <p className={dark ? "text-white/40" : "text-gray-400"}>아직 채팅이 없어요.</p>}
        {chat.map((m, i) => (
          <p key={i} className={clsx(m.system && (dark ? "text-amber-300/80" : "text-orange-500"), "break-words")}>
            {m.system ? (
              <>📢 {m.text}</>
            ) : (
              <>
                <b className={m.from === view?.me ? "text-amber-400" : ""}>{m.nickname}</b> {m.text}
              </>
            )}
          </p>
        ))}
      </div>
      <form onSubmit={submit} className="flex gap-2 p-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={100}
          placeholder="메시지 입력"
          className={clsx(
            "flex-1 min-w-0 rounded-xl px-3 py-2 text-sm outline-none",
            dark ? "bg-white/10 text-white placeholder-white/40" : "bg-white border-2 border-gray-200 focus:border-orange-300",
          )}
        />
        <button className="rounded-xl bg-orange-500 text-white font-bold px-3 text-sm">전송</button>
      </form>
    </div>
  );
}
