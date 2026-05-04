import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const rgb = (v: string) => `rgb(var(${v}) / <alpha-value>)`;

export default {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        mono: ["'JetBrains Mono Variable'", "'JetBrains Mono'", "ui-monospace", "monospace"],
      },
      colors: {
        bg: {
          DEFAULT: rgb("--bg"),
          subtle: rgb("--bg-subtle"),
        },
        surface: {
          DEFAULT: rgb("--surface"),
          raised: rgb("--surface-raised"),
          muted: rgb("--surface-muted"),
        },
        line: {
          DEFAULT: rgb("--line"),
          subtle: rgb("--line-subtle"),
          strong: rgb("--line-strong"),
        },
        text: {
          DEFAULT: rgb("--text"),
          muted: rgb("--text-muted"),
          subtle: rgb("--text-subtle"),
          faint: rgb("--text-faint"),
        },
        accent: {
          DEFAULT: rgb("--accent"),
          hover: rgb("--accent-hover"),
          active: rgb("--accent-active"),
          subtle: "rgb(var(--accent) / 0.12)",
          ring: "rgb(var(--accent) / 0.35)",
        },
        success: {
          DEFAULT: rgb("--success"),
          subtle: "rgb(var(--success) / 0.12)",
        },
        warning: {
          DEFAULT: rgb("--warning"),
          subtle: "rgb(var(--warning) / 0.12)",
        },
        danger: {
          DEFAULT: rgb("--danger"),
          bg: rgb("--danger-bg"),
          border: rgb("--danger-border"),
        },
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "6px",
        md: "6px",
        lg: "8px",
        xl: "12px",
      },
      boxShadow: {
        chrome: "0 1px 4px rgba(0,0,0,0.12)",
        subtle: "0 1px 4px rgba(0,0,0,0.08)",
        raised: "0 10px 30px rgba(0,0,0,0.45), 0 4px 12px rgba(0,0,0,0.3)",
        glow: "0 0 0 3px rgb(var(--accent) / 0.18)",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-200px 0" },
          "100%": { backgroundPosition: "200px 0" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
        wave: {
          "0%, 100%": { transform: "scaleY(0.3)" },
          "50%": { transform: "scaleY(1)" },
        },
        "spin-slow": {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
        "bg-drift": {
          "0%": { transform: "translate(0, 0)" },
          "50%": { transform: "translate(-12px, -8px)" },
          "100%": { transform: "translate(0, 0)" },
        },
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.6s linear infinite",
        "pulse-soft": "pulse-soft 1.6s ease-in-out infinite",
        wave: "wave 1s ease-in-out infinite",
        "spin-slow": "spin-slow 1.4s linear infinite",
        "bg-drift": "bg-drift 12s ease-in-out infinite",
        "fade-in": "fade-in 200ms ease-out both",
      },
      fontSize: {
        "2xs": ["10px", { lineHeight: "14px" }],
        xs: ["11px", { lineHeight: "16px" }],
        sm: ["12px", { lineHeight: "18px" }],
        base: ["13px", { lineHeight: "20px" }],
        md: ["14px", { lineHeight: "22px" }],
        lg: ["16px", { lineHeight: "24px" }],
        xl: ["20px", { lineHeight: "28px" }],
        "2xl": ["24px", { lineHeight: "32px" }],
      },
      letterSpacing: {
        wider: "0.04em",
        widest: "0.32em",
      },
    },
  },
  plugins: [animate],
} satisfies Config;
