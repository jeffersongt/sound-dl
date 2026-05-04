import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{html,ts,js}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      colors: {
        bg: "#0A0A0B",
        "bg-subtle": "#0F0F11",
        surface: "#16161A",
        "surface-raised": "#1C1C21",
        line: "#27272d",
        "line-strong": "#33333A",
        text: "#F5F5F7",
        "text-muted": "#A1A1AA",
        "text-subtle": "#71717A",
        "text-faint": "#52525B",
        accent: {
          DEFAULT: "#C084FC",
          hover: "#D0A0FF",
        },
        success: "#4ADE80",
        warning: "#FBBF24",
        danger: "#FF8A80",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "drift": {
          "0%, 100%": { transform: "translate(0, 0)" },
          "50%": { transform: "translate(-12px, -8px)" },
        },
      },
      animation: {
        "fade-up": "fade-up 600ms ease-out both",
        drift: "drift 14s ease-in-out infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
