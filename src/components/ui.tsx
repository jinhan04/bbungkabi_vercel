"use client";

import { ButtonHTMLAttributes, ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import clsx from "clsx";
import { X } from "lucide-react";
import { useClient } from "@/lib/client";
import { CardBack } from "./PlayingCard";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "gold" | "light";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-felt text-white hover:bg-felt-light shadow-pop",
  secondary: "bg-white text-ink border-2 border-felt/15 hover:border-felt/40 shadow-sm",
  ghost: "bg-transparent text-current hover:bg-black/5",
  danger: "bg-rose-600 text-white hover:bg-rose-500 shadow-pop",
  gold: "bg-gold text-amber-950 hover:bg-gold-light shadow-pop",
  light: "bg-white text-felt-dark hover:bg-white/90 shadow-pop",
};

/** 기본 버튼. 손가락으로 누르기 쉽게 최소 높이 48px */
export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={clsx(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 font-black transition",
        "active:translate-y-0.5 active:shadow-none disabled:opacity-40 disabled:pointer-events-none",
        VARIANTS[variant],
        className,
      )}
    />
  );
}

/** 아이콘만 있는 동그란 버튼 (44px) */
export function IconButton({
  label,
  dot,
  tone = "dark",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; dot?: boolean; tone?: "dark" | "light" }) {
  return (
    <button
      {...props}
      aria-label={label}
      title={label}
      className={clsx(
        "relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-95",
        tone === "dark" ? "bg-white/10 text-white hover:bg-white/20" : "bg-white text-ink shadow-sm border border-felt/10 hover:bg-felt/5",
        className,
      )}
    >
      {children}
      {dot && <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-bbung ring-2 ring-felt-dark" />}
    </button>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            className="w-full sm:max-w-lg max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-cream text-ink"
            initial={{ y: 40 }}
            animate={{ y: 0 }}
            exit={{ y: 40 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-2">
              <h2 className="text-xl font-black flex items-center gap-2">{title}</h2>
              <IconButton label="닫기" tone="light" onClick={onClose}>
                <X size={20} />
              </IconButton>
            </div>
            <div className="overflow-y-auto px-5 pb-safe">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toasts() {
  const { toasts } = useClient();
  return (
    <div
      aria-live="polite"
      className="fixed inset-x-0 z-[60] flex flex-col items-center gap-2 pointer-events-none px-3"
      style={{ top: "calc(max(0.5rem, env(safe-area-inset-top)) + 3.5rem)" }}
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            className={clsx(
              "max-w-sm rounded-2xl px-4 py-2.5 text-sm font-bold shadow-lg text-center",
              t.tone === "error" && "bg-rose-600 text-white",
              t.tone === "info" && "bg-ink/90 text-white",
              t.tone === "hot" && "bg-gold text-amber-950",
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
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-cream/95 text-ink p-6" role="status">
      <div className="text-center flex flex-col items-center">
        <div className="animate-bounce">
          <CardBack size="lg" />
        </div>
        <p className="mt-5 text-xl font-black">{status === "waking" ? "서버를 깨우는 중이에요..." : "서버에 연결 중..."}</p>
        {status === "waking" && (
          <p className="mt-2 text-sm text-ink/60 max-w-xs">한동안 아무도 없으면 서버가 잠들어요. 1분 정도만 기다려 주세요!</p>
        )}
      </div>
    </div>
  );
}

export function Avatar({ emoji, size = "md", dim }: { emoji: string; size?: "sm" | "md" | "lg"; dim?: boolean }) {
  return (
    <div
      aria-hidden
      className={clsx(
        "rounded-full bg-white flex items-center justify-center shadow-sm ring-1 ring-black/5 shrink-0",
        size === "sm" && "w-9 h-9 text-xl",
        size === "md" && "w-11 h-11 text-2xl",
        size === "lg" && "w-16 h-16 text-4xl",
        dim && "grayscale opacity-60",
      )}
    >
      {emoji}
    </div>
  );
}

/** 흰 카드 상자 (밝은 화면용) */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={clsx("rounded-3xl bg-white shadow-soft border border-felt/10", className)}>{children}</section>;
}
