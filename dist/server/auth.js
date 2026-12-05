"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.issueToken = issueToken;
exports.verifyToken = verifyToken;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const crypto_1 = require("crypto");
/**
 * 로그인 토큰 (브라우저에 저장되는 "출입증").
 * 닉네임이 아니라 이 토큰 안의 userId로 사람을 구분하므로, 같은 닉네임을 써도 남의 자리에 못 들어옵니다.
 * 카카오 로그인을 붙이면 userId가 "kakao:<id>" 형태가 됩니다.
 */
const SECRET = process.env.JWT_SECRET || (0, crypto_1.randomBytes)(32).toString("hex");
if (!process.env.JWT_SECRET)
    console.warn("[auth] JWT_SECRET이 없어 임시 비밀값을 씁니다. 서버를 다시 켜면 게스트 토큰이 초기화됩니다.");
function issueToken(userId) {
    return jsonwebtoken_1.default.sign({ sub: userId }, SECRET, { expiresIn: "180d" });
}
function verifyToken(token) {
    if (typeof token !== "string" || !token)
        return null;
    try {
        const p = jsonwebtoken_1.default.verify(token, SECRET);
        return typeof p === "object" && typeof p.sub === "string" ? p.sub : null;
    }
    catch {
        return null;
    }
}
