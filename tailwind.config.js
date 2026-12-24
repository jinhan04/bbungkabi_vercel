/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // 게임 테이블 (초록 펠트)
        felt: { DEFAULT: "#1d5c3f", dark: "#0f3624", deep: "#0a2619", light: "#2a7a54" },
        wood: { DEFAULT: "#7a4a24", dark: "#4f2e14" },
        // 밝은 화면 배경
        cream: "#fff8ec",
        // 강조 (금색)
        gold: { DEFAULT: "#f5b700", light: "#ffd54a", dark: "#b45309" },
        bbung: { DEFAULT: "#ff3b30", dark: "#b3170f" },
        ink: "#1f2a24",
      },
      fontFamily: {
        sans: ["Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 2px 6px rgba(0,0,0,.25), 0 1px 0 rgba(255,255,255,.6) inset",
        pop: "0 4px 0 rgba(0,0,0,.18)",
        soft: "0 8px 24px -8px rgba(15,54,36,.25)",
      },
      spacing: {
        "safe-b": "env(safe-area-inset-bottom)",
        "safe-t": "env(safe-area-inset-top)",
      },
    },
  },
  plugins: [],
};
