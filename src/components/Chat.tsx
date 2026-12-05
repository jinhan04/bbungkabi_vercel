"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Megaphone, Send } from "lucide-react";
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
      <div ref={listRef} className="flex-1 overflow-y-auto space-y-1 text-sm px-4 py-2">
        {chat.length === 0 && <p className={dark ? "text-white/50" : "text-ink/40"}>아직 채팅이 없어요.</p>}
        {chat.map((m, i) => (
          <p key={i} className={clsx(m.system && (dark ? "text-gold-light" : "text-felt font-bold"), "break-words")}>
            {m.system ? (
              <><Megaphone size={14} className="inline -mt-0.5 mr-1" aria-hidden />{m.text}</>
            ) : (
              <>
                <b className={m.from === view?.me ? "text-felt" : ""}>{m.nickname}</b> {m.text}
              </>
            )}
          </p>
        ))}
      </div>
      <form onSubmit={submit} className="flex gap-2 px-3 pb-3 pt-1">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={100}
          placeholder="메시지 입력"
          className={clsx(
            "flex-1 min-w-0 min-h-11 rounded-xl px-3 text-base outline-none",
            dark ? "bg-white/10 text-white placeholder-white/40" : "bg-white border-2 border-ink/10 focus:border-felt",
          )}
        />
        <button className="h-11 w-11 shrink-0 rounded-xl bg-felt text-white inline-flex items-center justify-center" aria-label="전송">
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}
