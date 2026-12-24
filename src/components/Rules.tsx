"use client";

import { Calculator, Flag, Repeat, Sparkles, Target, Zap, BookOpen } from "lucide-react";
import { Modal } from "./ui";

const ICONS = [Target, Repeat, Zap, Sparkles, Calculator, Flag];

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "목표",
    items: ["모든 라운드 점수 합계가 가장 낮은 사람이 이겨요.", "A=1, J=11, Q=12, K=13, 나머지는 숫자 그대로."],
  },
  {
    title: "내 차례",
    items: [
      "카드 1장 뽑고(6장) → 1장 내기(5장).",
      "뽑기 전이라면 대신 스탑 할 수 있어요.",
      "시간이 지나면 자동으로 뽑고 가장 높은 카드를 내요. (어벙 옵션이면 +10점)",
    ],
  },
  {
    title: "뻥",
    items: [
      "직전에 나온 카드와 같은 숫자 2장이 있으면 내 차례가 아니어도 뻥!",
      "다음 사람이 카드를 뽑기 전까지만 가능. 자기가 낸 카드엔 안 돼요.",
      "뻥 2장 + 1장 더 내고, 다음 차례는 뻥한 사람의 다음 사람.",
      "뻥 당한 카드를 낸 사람은 +30점. 뻥으로 손패가 0장이면 라운드 끝!",
      "바가지 알림 = 그 사람이 뻥으로 끝낼 수 있으니 조심하라는 뜻.",
    ],
  },
  {
    title: "족보 (뽑아서 6장일 때)",
    items: [
      "스트레이트 6장 연속 → -합계 (A는 A-2-3… 또는 …Q-K-A, K-A-2는 안 됨)",
      "페어페어페어 · 트리플트리플 → 0점",
      "로우(합계 14 이하) → -100점",
      "하이(합계 65 이상) → -합계",
      "족보 완성을 누르면 라운드가 바로 끝나요.",
    ],
  },
  {
    title: "점수",
    items: [
      "같은 숫자 3장은 0점 (4장은 그냥 합계).",
      "손패가 같은 숫자 3장뿐이면 0점이라 바로 종료 선언 가능.",
      "스탑: 나보다 같거나 낮은 사람이 있으면 실패 → 나는 +30점, 그 사람들은 0점.",
      "마지막 라운드 2배 옵션이 켜져 있으면 점수 ×2.",
    ],
  },
  {
    title: "라운드 끝",
    items: ["스탑 · 족보 완성 · 3장 종료 선언 · 뻥으로 0장 · 덱이 다 떨어졌을 때 (마지막 장 뽑은 사람이 1장 내면 끝)"],
  },
];

export function RulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title={<><BookOpen size={22} className="text-felt" aria-hidden /> 뻥카비 규칙</>}>
      <div className="space-y-5 pb-4">
        {SECTIONS.map((s, idx) => {
          const Icon = ICONS[idx];
          return (
          <section key={s.title}>
            <h3 className="font-black text-felt mb-1.5 flex items-center gap-1.5">
              <Icon size={18} aria-hidden /> {s.title}
            </h3>
            <ul className="space-y-1 text-[15px] leading-relaxed">
              {s.items.map((i) => (
                <li key={i} className="pl-3 relative before:content-['•'] before:absolute before:left-0 before:text-gold-dark">
                  {i}
                </li>
              ))}
            </ul>
          </section>
          );
        })}
      </div>
    </Modal>
  );
}
