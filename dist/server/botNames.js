"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.botName = botName;
const NAMES = [
    "블러프킹", "포커여우", "하트여왕", "스페이드마법사", "뻥요정", "카드요정", "대충내봇", "정직한봇",
    "모찌고래", "라떼호랑이", "초코칩", "수달선생", "딜러토끼", "고수인척", "말수적은봇", "옥교수님",
];
const ADJ = ["용감한", "수줍은", "재빠른", "뻔뻔한", "느긋한", "진지한", "달콤한", "시끄러운"];
const ANIMAL = ["여우", "늑대", "토끼", "고양이", "곰", "판다", "수달", "펭귄", "부엉이", "너구리"];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
/** 방에 없는 봇 이름 하나 */
function botName(taken) {
    const free = NAMES.filter((n) => !taken.has(n));
    if (free.length)
        return pick(free);
    for (let i = 0; i < 100; i++) {
        const n = `${pick(ADJ)} ${pick(ANIMAL)}`;
        if (!taken.has(n))
            return n;
    }
    return `봇${Math.floor(Math.random() * 10000)}`;
}
