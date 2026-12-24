"use client";

import { AnimatePresence, motion } from "framer-motion";

export type BbungFxData = {
  id: number;
  bbunger: string; // 뻥한 사람 이름
  inducer: string; // 카드 낸 사람(당한 사람) 이름
  role: "me" | "victim" | "watch"; // 내가 뻥함 / 내가 당함 / 구경
  line: string;
};

// 상황별 약올리는 문구 ({b}=뻥한 사람, {i}=당한 사람)
const LINES: Record<BbungFxData["role"], string[]> = {
  me: ["잘 먹겠습니다 😋", "이 카드 기다렸지롱 ㅋㅋ", "{i}님 고마워요~ 🙏", "뻥이요~ 😝", "땡큐 베리 머치 ㅋ"],
  victim: ["{b}: 잘 먹을게요 ㅋㅋㅋ", "아 그거 내지 말걸… 😭", "+30점 배달 완료 🛵", "{b}: 이걸 내주시네? 😏", "눈물의 +30… 🥲"],
  watch: ["{i}님 +30점 축하드려요 ㅋ", "{b}: 감사합니다 {i}님~ 😋", "{i}님 표정 관리 중 😐", "와 이걸 뻥하네 ㅋㅋ", "{i}님 +30 적립 완료 💸"],
};

export function pickLine(role: BbungFxData["role"], bbunger: string, inducer: string): string {
  const list = LINES[role];
  return list[Math.floor(Math.random() * list.length)].replaceAll("{b}", bbunger).replaceAll("{i}", inducer);
}

/** 뻥 연출: 빨간 번쩍 → 도장처럼 쾅 찍히는 "뻥!" → 약올리는 말풍선 → +30 떠오름 */
export function BbungFx({ fx, bonus }: { fx: BbungFxData | null; bonus: number }) {
  return (
    <AnimatePresence>
      {fx && (
        <motion.div
          key={fx.id}
          className="fixed inset-0 z-40 flex flex-col items-center justify-center pointer-events-none overflow-hidden"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          aria-live="assertive"
        >
          {/* 빨간 번쩍 */}
          <motion.div
            className="absolute inset-0 bg-[radial-gradient(circle,rgba(255,59,48,.55)_0%,rgba(0,0,0,.55)_70%)]"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0.75] }}
            transition={{ duration: 0.35 }}
          />
          {/* 사방으로 튀는 줄 */}
          <motion.div
            className="absolute w-[160vmax] h-[160vmax] bg-[repeating-conic-gradient(rgba(255,213,74,.35)_0deg_6deg,transparent_6deg_18deg)]"
            initial={{ scale: 0.2, rotate: 0, opacity: 0 }}
            animate={{ scale: 1, rotate: 25, opacity: 1 }}
            transition={{ duration: 1.0, ease: "easeOut" }}
          />

          {/* 도장 "뻥!" */}
          <motion.div
            className="relative"
            initial={{ scale: 4, rotate: -25, opacity: 0 }}
            animate={{ scale: [4, 0.9, 1.08, 1], rotate: [-25, -8, -12, -10], opacity: 1 }}
            transition={{ duration: 0.3, times: [0, 0.6, 0.8, 1] }}
          >
            <span className="block text-[7.5rem] leading-none font-black text-bbung [-webkit-text-stroke:5px_#fff] [paint-order:stroke_fill] drop-shadow-[0_8px_0_rgba(0,0,0,.35)]">
              뻥!
            </span>
          </motion.div>

          {/* 누가 누구를 */}
          <motion.p
            className="relative mt-3 rounded-full bg-black/60 px-4 py-1.5 text-lg font-black text-white"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.2 }}
          >
            {fx.role === "me" ? "내가" : fx.bbunger} 👉 {fx.role === "victim" ? "내 카드" : `${fx.inducer}`}
          </motion.p>

          {/* 약올리는 말풍선 */}
          <motion.div
            className="relative mt-4 max-w-[85vw]"
            initial={{ scale: 0, rotate: 8 }}
            animate={{ scale: 1, rotate: [8, -4, 3, 0] }}
            transition={{ delay: 0.3, type: "spring", damping: 12, stiffness: 320 }}
          >
            <div className="rounded-3xl bg-white px-5 py-3 text-center text-xl font-black text-ink shadow-2xl">{fx.line}</div>
            <div className="absolute -top-2 left-1/2 -ml-2 h-4 w-4 rotate-45 bg-white" />
          </motion.div>

          {/* +30 떠오름 */}
          <motion.div
            className="relative mt-5 text-4xl font-black text-gold-light [text-shadow:0_3px_0_#b45309]"
            initial={{ y: 30, opacity: 0, scale: 0.6 }}
            animate={{ y: [30, 0, -40], opacity: [0, 1, 0], scale: [0.6, 1.2, 1] }}
            transition={{ delay: 0.4, duration: 0.8, times: [0, 0.3, 1] }}
          >
            {fx.role === "victim" ? "나" : fx.inducer} +{bonus} 😜
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
