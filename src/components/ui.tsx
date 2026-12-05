"use client";

import { ButtonHTMLAttributes, ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import clsx from "clsx";
import { useClient } from "@/lib/client";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "gold" | "purple";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-orange-500 text-white hover:bg-orange-600",
  secondary: "bg-white text-gray-800 border-2 border-gray-200 hover:border-orange-300",
  ghost: "bg-transparent text-current hover:bg-black/5 shadow-none",
  danger: "bg-rose-500 text-white hover:bg-rose-600",
  gold: "bg-amber-400 text-amber-950 hover:bg-amber-300",
  purple: "bg-violet-500 text-white hover:bg-violet-600",
};

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={clsx(
        "rounded-2xl px-4 py-3 font-black shadow-pop transition active:translate-y-0.5 active:shadow-none",
        "disabled:opacity-40 disabled:pointer-events-none",
        VARIANTS[variant],
        className,
      )}
    />
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="w-full sm:max-w-lg max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-cream text-gray-800 p-5"
            initial={{ y: 40 }}
            animate={{ y: 0 }}
            exit={{ y: 40 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xl font-black">{title}</h2>
              <button onClick={onClose} className="text-2xl px-2" aria-label="닫기">
                ✕
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toasts() {
  const { toasts } = useClient();
  return (
    <div className="fixed top-3 inset-x-0 z-[60] flex flex-col items-center gap-2 pointer-events-none px-3">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            className={clsx(
              "rounded-full px-4 py-2 text-sm font-bold shadow-lg",
              t.tone === "error" && "bg-rose-600 text-white",
              t.tone === "info" && "bg-gray-900/90 text-white",
              t.tone === "hot" && "bg-amber-400 text-amber-950",
            )}
          >
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** 서버가 잠들어 있을 때 (무료 서버는 처음 접속에 1분 정도 걸릴 수 있음) */
export function ConnectionOverlay() {
  const { status, profile } = useClient();
  if (!profile || status === "online" || status === "idle") return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-cream/95 text-gray-800 p-6">
      <div className="text-center">
        <div className="text-6xl animate-bounce">🃏</div>
        <p className="mt-4 text-xl font-black">
          {status === "waking" ? "서버를 깨우는 중이에요..." : "서버에 연결 중..."}
        </p>
        {status === "waking" && (
          <p className="mt-2 text-sm text-gray-500">
            한동안 아무도 없으면 서버가 잠들어요. 1분 정도만 기다려 주세요!
          </p>
        )}
      </div>
    </div>
  );
}

export function Avatar({ emoji, size = "md", dim }: { emoji: string; size?: "sm" | "md" | "lg"; dim?: boolean }) {
  return (
    <div
      className={clsx(
        "rounded-full bg-white flex items-center justify-center shadow-md shrink-0",
        size === "sm" && "w-8 h-8 text-lg",
        size === "md" && "w-12 h-12 text-2xl",
        size === "lg" && "w-16 h-16 text-4xl",
        dim && "grayscale opacity-60",
      )}
    >
      {emoji}
    </div>
  );
}
