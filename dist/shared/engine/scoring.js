"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isStraight = isStraight;
exports.jokbosOf = jokbosOf;
exports.jokboScore = jokboScore;
exports.bestJokbo = bestJokbo;
exports.handScore = handScore;
exports.isThreeOfAKindHand = isThreeOfAKindHand;
exports.isBagaji = isBagaji;
const cards_1 = require("./cards");
const sum = (cards) => cards.reduce((s, c) => s + (0, cards_1.valueOf)(c), 0);
function rankCounts(cards) {
    const m = new Map();
    for (const c of cards)
        m.set((0, cards_1.rankOf)(c), (m.get((0, cards_1.rankOf)(c)) ?? 0) + 1);
    return m;
}
/**
 * 6장 연속인지. A는 1(A-2-3…) 또는 K 다음(…Q-K-A)으로만 쓸 수 있고
 * K-A-2처럼 넘어가는 것은 안 됩니다.
 */
function isStraight(cards) {
    if (cards.length !== 6)
        return false;
    const low = cards.map(cards_1.valueOf).sort((a, b) => a - b);
    const consecutive = (v) => v.every((x, i) => i === 0 || x === v[i - 1] + 1);
    if (consecutive(low))
        return true;
    const high = cards.map((c) => ((0, cards_1.rankOf)(c) === "A" ? 14 : (0, cards_1.valueOf)(c))).sort((a, b) => a - b);
    return consecutive(high);
}
/** 6장 손패가 해당하는 족보 목록 */
function jokbosOf(cards) {
    if (cards.length !== 6)
        return [];
    const counts = [...rankCounts(cards).values()];
    const total = sum(cards);
    const found = [];
    if (isStraight(cards))
        found.push("straight");
    if (counts.length === 3 && counts.every((c) => c === 2))
        found.push("pairPairPair");
    if (counts.length === 2 && counts.every((c) => c === 3))
        found.push("tripleTriple");
    if (total <= 14)
        found.push("low");
    if (total >= 65)
        found.push("high");
    return found;
}
function jokboScore(type, cards) {
    switch (type) {
        case "straight":
        case "high":
            return -sum(cards);
        case "low":
            return -100;
        default:
            return 0;
    }
}
/** 족보가 여러 개면 가장 낮은(유리한) 점수. 족보가 없으면 null */
function bestJokbo(cards) {
    let best = null;
    for (const type of jokbosOf(cards)) {
        const score = jokboScore(type, cards);
        if (!best || score < best.score)
            best = { type, score };
    }
    return best;
}
/** 족보가 아닌 일반 손패 점수: 합계, 단 같은 숫자 정확히 3장은 0점 (4장은 그냥 합계) */
function handScore(cards) {
    const counts = rankCounts(cards);
    const triples = [...counts.entries()].filter(([, n]) => n === 3).map(([r]) => r);
    if (triples.length === 1) {
        return sum(cards.filter((c) => (0, cards_1.rankOf)(c) !== triples[0]));
    }
    return sum(cards);
}
/** 손패가 정확히 3장이고 전부 같은 숫자인지 (3장 종료 선언 조건) */
function isThreeOfAKindHand(cards) {
    return cards.length === 3 && rankCounts(cards).size === 1;
}
/** 바가지 알림 조건: 2장 페어, 또는 5장 풀하우스 */
function isBagaji(cards) {
    const counts = [...rankCounts(cards).values()].sort((a, b) => b - a);
    if (cards.length === 2)
        return counts[0] === 2;
    if (cards.length === 5)
        return counts[0] === 3 && counts[1] === 2;
    return false;
}
