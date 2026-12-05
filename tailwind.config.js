/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        felt: { DEFAULT: "#1d5c3f", dark: "#123d29", light: "#2a7a54" },
        wood: { DEFAULT: "#7a4a24", dark: "#4f2e14" },
        cream: "#fff8ec",
        bbung: "#ff3b30",
      },
      fontFamily: {
        sans: ["Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 2px 6px rgba(0,0,0,.25), 0 1px 0 rgba(255,255,255,.6) inset",
        pop: "0 6px 0 rgba(0,0,0,.18)",
      },
    },
  },
  plugins: [],
};
