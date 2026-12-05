"use client";

import clsx from "clsx";
import { motion } from "framer-motion";

const RED = new Set(["♥", "♦"]);

type Size = "xs" | "sm" | "md" | "lg";
const SIZES: Record<Size, string> = {
  xs: "w-6 h-9 text-[10px] rounded",
  sm: "w-10 h-14 text-xs rounded-md",
  md: "w-14 h-20 text-sm rounded-lg",
  lg: "w-20 h-28 text-lg rounded-xl",
};

/** 카드 앞면. card 예: "10♥" */
export function PlayingCard({
  card,
  size = "md",
  selected,
  dim,
  onClick,
}: {
  card: string;
  size?: Size;
  selected?: boolean;
  dim?: boolean;
  onClick?: () => void;
}) {
  const suit = card.slice(-1);
  const rank = card.slice(0, -1);
  const red = RED.has(suit);
  return (
    <motion.button
      type="button"
      layout
      onClick={onClick}
      disabled={!onClick}
      animate={{ y: selected ? -14 : 0 }}
      className={clsx(
        "relative bg-white shadow-card border border-gray-200 select-none shrink-0 font-black",
        SIZES[size],
        red ? "text-rose-600" : "text-gray-900",
        selected && "ring-4 ring-amber-400",
        dim && "brightness-75",
        onClick ? "cursor-pointer" : "cursor-default",
      )}
      aria-label={card}
    >
      <span className="absolute top-0.5 left-1 leading-none">{rank}</span>
      <span className="absolute inset-0 flex items-center justify-center text-[1.8em] leading-none">{suit}</span>
      {size !== "xs" && (
        <span className="absolute bottom-0.5 right-1 leading-none rotate-180">{rank}</span>
      )}
    </motion.button>
  );
}

/** 카드 뒷면 */
export function CardBack({ size = "sm", className }: { size?: Size; className?: string }) {
  return (
    <div
      className={clsx(
        SIZES[size],
        "shrink-0 border-2 border-white shadow-card bg-[repeating-linear-gradient(45deg,#e0533d_0_6px,#c2412e_6px_12px)]",
        className,
      )}
    />
  );
}
