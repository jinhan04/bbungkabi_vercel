"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Game = exports.DEFAULT_SETTINGS = void 0;
exports.highestCard = highestCard;
const cards_1 = require("./cards");
const scoring_1 = require("./scoring");
exports.DEFAULT_SETTINGS = {
    rounds: 5,
    turnSeconds: 10,
    doubleFinal: true,
    uhbbung: false,
    stopPenalty: 30,
    bbungBonus: 30,
    uhbbungPenalty: 10,
};
class Game {
    players;
    settings;
    rng;
    round = 0;
    phase = "roundOver";
    deck = [];
    hands = {};
    pile = [];
    turn = 0; // 지금 차례인 플레이어 번호
    bbunger = null; // 뻥 후 추가 1장을 내야 하는 사람
    bonus = {};
    penalty = {};
    history = [];
    constructor(players, settings = {}, rng = Math.random) {
        if (players.length < 1 || players.length > 6)
            throw new Error("플레이어는 1~6명이어야 합니다.");
        if (new Set(players).size !== players.length)
            throw new Error("플레이어 이름이 겹칩니다.");
        this.players = [...players];
        this.settings = { ...exports.DEFAULT_SETTINGS, ...settings };
        this.rng = rng;
    }
    // ───────── 조회 ─────────
    get currentPlayer() {
        return this.players[this.turn];
    }
    /** 지금 행동해야 하는 사람 (뻥 후 추가 1장 단계면 뻥한 사람) */
    get actor() {
        if (this.phase === "bbungExtra")
            return this.bbunger;
        if (this.phase === "draw" || this.phase === "discard")
            return this.currentPlayer;
        return null;
    }
    get lastPlayed() {
        return this.pile[this.pile.length - 1];
    }
    /** 지금 이 사람이 뻥할 수 있는지 (있으면 낼 2장) */
    bbungOption(player) {
        if (this.phase !== "draw")
            return null;
        const last = this.lastPlayed;
        if (!last || last.by === player)
            return null;
        const same = (this.hands[player] ?? []).filter((c) => (0, cards_1.rankOf)(c) === (0, cards_1.rankOf)(last.card));
        return same.length >= 2 ? same.slice(0, 2) : null;
    }
    canStop(player) {
        return this.phase === "draw" && this.currentPlayer === player;
    }
    canDeclareJokbo(player) {
        return this.phase === "discard" && this.currentPlayer === player && (0, scoring_1.bestJokbo)(this.hands[player]) !== null;
    }
    canDeclareThree(player) {
        return this.phase === "discard" && this.currentPlayer === player && (0, scoring_1.isThreeOfAKindHand)(this.hands[player]);
    }
    totals() {
        const t = {};
        for (const p of this.players)
            t[p] = this.history.reduce((s, r) => s + (r.final[p] ?? 0), 0);
        return t;
    }
    standings() {
        const totals = this.totals();
        const sorted = [...this.players].sort((a, b) => totals[a] - totals[b]);
        return sorted.map((player) => ({
            player,
            total: totals[player],
            // 동점은 공동 순위: 나보다 점수가 낮은 사람 수 + 1
            rank: sorted.filter((q) => totals[q] < totals[player]).length + 1,
            rounds: this.history.map((r) => r.final[player] ?? 0),
        }));
    }
    // ───────── 라운드 시작 ─────────
    startRound() {
        if (this.phase !== "roundOver")
            return fail("라운드가 아직 진행 중입니다.");
        if (this.round >= this.settings.rounds)
            return fail("모든 라운드가 끝났습니다.");
        this.round += 1;
        this.deck = (0, cards_1.shuffle)((0, cards_1.createDeck)(), this.rng);
        this.pile = [];
        this.bbunger = null;
        this.hands = {};
        this.bonus = {};
        this.penalty = {};
        for (const p of this.players) {
            this.hands[p] = this.deck.splice(0, 5);
            this.bonus[p] = 0;
            this.penalty[p] = 0;
        }
        const prev = this.history[this.history.length - 1];
        let candidates = this.players;
        if (prev) {
            const min = Math.min(...this.players.map((p) => prev.final[p] ?? 0));
            candidates = this.players.filter((p) => (prev.final[p] ?? 0) === min);
        }
        const first = candidates[Math.floor(this.rng() * candidates.length)];
        this.turn = this.players.indexOf(first);
        this.phase = "draw";
        return ok([
            { type: "roundStarted", round: this.round, firstPlayer: first },
            { type: "turn", player: first, phase: "draw" },
        ]);
    }
    // ───────── 행동 ─────────
    draw(player) {
        if (this.phase !== "draw" || this.currentPlayer !== player)
            return fail("지금은 카드를 뽑을 수 없습니다.");
        const card = this.deck.shift();
        if (!card)
            return fail("덱이 비었습니다.");
        this.hands[player].push(card);
        this.phase = "discard";
        return ok([
            { type: "drew", player, deckLeft: this.deck.length },
            { type: "turn", player, phase: "discard" },
        ]);
    }
    /** 카드 1장 내기 (일반 턴의 내기, 또는 뻥 후 추가 1장) */
    discard(player, card, auto = false) {
        const isExtra = this.phase === "bbungExtra";
        if (isExtra ? this.bbunger !== player : this.phase !== "discard" || this.currentPlayer !== player) {
            return fail("지금은 카드를 낼 수 없습니다.");
        }
        const hand = this.hands[player];
        const idx = hand.indexOf(card);
        if (idx === -1)
            return fail("손에 없는 카드입니다.");
        hand.splice(idx, 1);
        this.pile.push({ by: player, card });
        const events = [{ type: "discarded", player, card, auto }];
        if ((0, scoring_1.isBagaji)(hand))
            events.push({ type: "bagaji", player });
        // 덱이 비었으면 (마지막 장을 뽑은 사람이 1장 낸 것) 라운드 종료
        if (!isExtra && this.deck.length === 0) {
            return ok([...events, ...this.endRound("deckEmpty", player)]);
        }
        this.bbunger = null;
        this.turn = (this.players.indexOf(player) + 1) % this.players.length;
        this.phase = "draw";
        events.push({ type: "turn", player: this.currentPlayer, phase: "draw" });
        return ok(events);
    }
    bbung(player, cards) {
        if (this.phase !== "draw")
            return fail("지금은 뻥할 수 없습니다.");
        const last = this.lastPlayed;
        if (!last)
            return fail("뻥할 카드가 없습니다.");
        if (last.by === player)
            return fail("자기가 낸 카드에는 뻥할 수 없습니다.");
        if (cards.length !== 2 || cards[0] === cards[1])
            return fail("같은 숫자 2장을 골라야 합니다.");
        if (!cards.every((c) => (0, cards_1.rankOf)(c) === (0, cards_1.rankOf)(last.card)))
            return fail("직전 카드와 같은 숫자여야 합니다.");
        const hand = this.hands[player];
        if (!hand || !cards.every((c) => hand.includes(c)))
            return fail("손에 없는 카드입니다.");
        for (const c of cards) {
            hand.splice(hand.indexOf(c), 1);
            this.pile.push({ by: player, card: c });
        }
        this.bonus[last.by] += this.settings.bbungBonus;
        const events = [{ type: "bbung", player, cards, inducer: last.by }];
        if (hand.length === 0) {
            return ok([...events, ...this.endRound("bbungOut", player)]);
        }
        this.bbunger = player;
        this.turn = this.players.indexOf(player);
        this.phase = "bbungExtra";
        events.push({ type: "turn", player, phase: "bbungExtra" });
        return ok(events);
    }
    stop(player) {
        if (!this.canStop(player))
            return fail("스탑은 내 턴, 카드를 뽑기 전에만 할 수 있습니다.");
        return ok(this.endRound("stop", player));
    }
    declareJokbo(player) {
        if (!this.canDeclareJokbo(player))
            return fail("족보가 아닙니다.");
        return ok(this.endRound("jokbo", player));
    }
    declareThree(player) {
        if (!this.canDeclareThree(player))
            return fail("같은 숫자 3장일 때만 선언할 수 있습니다.");
        return ok(this.endRound("threeOfAKind", player));
    }
    /** 시간 초과: 자동으로 뽑고 가장 높은 카드를 냅니다. */
    timeout() {
        const player = this.actor;
        if (!player)
            return fail("진행 중인 턴이 없습니다.");
        const p = this.settings.uhbbung ? this.settings.uhbbungPenalty : 0;
        this.penalty[player] += p;
        const events = [{ type: "timeout", player, penalty: p }];
        if (this.phase === "draw") {
            const r = this.draw(player);
            if (!r.ok)
                return r;
            events.push(...r.events);
        }
        const r = this.discard(player, highestCard(this.hands[player]), true);
        if (!r.ok)
            return r;
        return ok([...events, ...r.events]);
    }
    // ───────── 라운드 종료 / 점수 ─────────
    endRound(reason, by) {
        const base = {};
        for (const p of this.players)
            base[p] = (0, scoring_1.handScore)(this.hands[p]);
        let stopFailed;
        let jokbo;
        if (reason === "jokbo" && by) {
            const j = (0, scoring_1.bestJokbo)(this.hands[by]);
            base[by] = j.score;
            jokbo = j.type;
        }
        if (reason === "threeOfAKind" && by)
            base[by] = 0;
        if (reason === "stop" && by) {
            const mine = base[by];
            const lowerOrEqual = this.players.filter((p) => p !== by && base[p] <= mine);
            stopFailed = lowerOrEqual.length > 0;
            if (stopFailed) {
                base[by] = mine + this.settings.stopPenalty;
                for (const p of lowerOrEqual)
                    base[p] = 0;
            }
        }
        const isFinalDouble = this.settings.doubleFinal && this.round === this.settings.rounds;
        const final = {};
        for (const p of this.players) {
            const s = base[p] + this.bonus[p];
            final[p] = (isFinalDouble ? s * 2 : s) + this.penalty[p];
        }
        const result = {
            round: this.round,
            reason,
            by,
            stopFailed,
            jokbo,
            hands: Object.fromEntries(this.players.map((p) => [p, [...this.hands[p]]])),
            base,
            bonus: { ...this.bonus },
            penalty: { ...this.penalty },
            final,
        };
        this.history.push(result);
        this.bbunger = null;
        const events = [{ type: "roundEnded", result }];
        if (this.round >= this.settings.rounds) {
            this.phase = "gameOver";
            events.push({ type: "gameEnded", standings: this.standings() });
        }
        else {
            this.phase = "roundOver";
        }
        return events;
    }
}
exports.Game = Game;
function highestCard(hand) {
    return hand.reduce((best, c) => ((0, cards_1.valueOf)(c) > (0, cards_1.valueOf)(best) ? c : best), hand[0]);
}
function ok(events) {
    return { ok: true, events };
}
function fail(error) {
    return { ok: false, error };
}
