"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RANKS = exports.SUITS = void 0;
exports.rankOf = rankOf;
exports.valueOf = valueOf;
exports.createDeck = createDeck;
exports.shuffle = shuffle;
exports.sameRank = sameRank;
// 카드 표현: "A♠", "10♥", "K♦" 처럼 숫자(랭크) + 무늬
exports.SUITS = ["♠", "♥", "♣", "♦"];
exports.RANKS = [
    "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K",
];
function rankOf(card) {
    return card.slice(0, -1);
}
/** 점수용 값: A=1, J=11, Q=12, K=13 */
function valueOf(card) {
    const r = rankOf(card);
    if (r === "A")
        return 1;
    if (r === "J")
        return 11;
    if (r === "Q")
        return 12;
    if (r === "K")
        return 13;
    return Number(r);
}
function createDeck() {
    const deck = [];
    for (const s of exports.SUITS)
        for (const r of exports.RANKS)
            deck.push(`${r}${s}`);
    return deck;
}
function shuffle(arr, rng) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}
function sameRank(a, b) {
    return rankOf(a) === rankOf(b);
}
