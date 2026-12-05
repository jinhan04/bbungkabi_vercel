"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decideTurn = decideTurn;
exports.decideBbung = decideBbung;
exports.thinkMs = thinkMs;
const game_1 = require("./game");
const scoring_1 = require("./scoring");
/** 봇이 자기 차례(또는 뻥 후 추가 1장)에 할 행동을 고릅니다. */
function decideTurn(game, bot, difficulty, rng) {
    if (game.actor !== bot)
        return null;
    const hand = game.hands[bot];
    if (game.phase === "bbungExtra")
        return { type: "discard", card: (0, game_1.highestCard)(hand) };
    if (game.phase === "draw") {
        if (shouldStop(hand, game.deck.length, difficulty, rng))
            return { type: "stop" };
        return { type: "draw" };
    }
    if (game.phase === "discard") {
        if (game.canDeclareJokbo(bot))
            return { type: "jokbo" };
        if ((0, scoring_1.isThreeOfAKindHand)(hand))
            return { type: "three" };
        return { type: "discard", card: (0, game_1.highestCard)(hand) };
    }
    return null;
}
/** 다른 사람이 낸 카드에 뻥할지. 쉬움 봇은 가끔 놓칩니다. */
function decideBbung(game, bot, difficulty, rng) {
    const cards = game.bbungOption(bot);
    if (!cards)
        return null;
    const missChance = difficulty === "easy" ? 0.3 : difficulty === "normal" ? 0.1 : 0;
    if (rng() < missChance)
        return null;
    return { type: "bbung", cards };
}
function shouldStop(hand, deckLeft, difficulty, rng) {
    let threshold = difficulty === "easy" ? 20 : difficulty === "hard" ? 12 : 16;
    if (deckLeft <= 10)
        threshold += 2;
    threshold += Math.floor(rng() * 5) - 2;
    return (0, scoring_1.handScore)(hand) <= threshold;
}
/** 봇이 생각하는 시간 (ms) */
function thinkMs(difficulty, rng) {
    const [min, max] = difficulty === "hard" ? [700, 1400] : difficulty === "normal" ? [600, 1200] : [500, 1000];
    return Math.floor(min + rng() * (max - min));
}
