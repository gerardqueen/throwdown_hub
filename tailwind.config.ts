import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#0B0B0C", 900: "#0B0B0C", 800: "#141416", 700: "#1C1C1F", 600: "#26262A", 500: "#3A3A40" },
        chalk: { DEFAULT: "#F2F0EB", dim: "#A9A7A1", mute: "#6E6C67" },
        signal: { DEFAULT: "#2F91F5", hot: "#5AA8F7" }, graft: { blue: "#2F91F5", deep: "#2F82D6", orange: "#F26A21" },
        ok: "#3DDC84",
        warn: "#FFC233",
        bad: "#FF4D4D",
      },
      fontFamily: {
        display: ['"Big Shoulders Display"', "Impact", "sans-serif"],
        sans: ['"Inter Tight"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
} satisfies Config;
