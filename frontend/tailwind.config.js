/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Fraunces"', "Georgia", "serif"],
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      colors: {
        hearth: {
          950: "#0a0f14",
          900: "#0f171e",
          850: "#141f28",
          800: "#1a2834",
          700: "#243645",
        },
        cream: {
          50: "#fcfaf6",
          100: "#f4ede2",
          200: "#e6d8c3",
          300: "#cdb89a",
        },
        amberwarm: {
          300: "#f3c78a",
          400: "#eab063",
          500: "#d9913b",
          600: "#b87124",
        },
        pine: {
          300: "#6ee7b7",
          400: "#34d399",
          500: "#10b981",
        },
        glacier: {
          200: "#bae6fd",
          300: "#7dd3fc",
          400: "#38bdf8",
          500: "#0ea5e9",
        },
      },
      boxShadow: {
        frost: "0 12px 40px -16px rgba(0, 0, 0, 0.7), inset 0 1px 0 0 rgba(255, 255, 255, 0.06)",
        hearth: "0 0 0 1px rgba(234, 176, 99, 0.28), 0 16px 40px -12px rgba(217, 145, 59, 0.22)",
        glacier: "0 0 0 1px rgba(125, 211, 252, 0.25), 0 14px 34px -14px rgba(56, 189, 248, 0.25)",
      },
      animation: {
        "fade-up": "fadeUp 0.45s cubic-bezier(0.16, 1, 0.3, 1) both",
        "slide-in-right": "slideInRight 0.35s cubic-bezier(0.16, 1, 0.3, 1) both",
        "pulse-warm": "pulseWarm 2.6s ease-in-out infinite",
        "toast-in": "toastIn 0.32s cubic-bezier(0.16, 1, 0.3, 1) both",
        "stamp-in": "stampIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) both",
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        slideInRight: {
          "0%": { opacity: "0", transform: "translateX(28px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        pulseWarm: {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(234, 176, 99, 0.45)" },
          "50%": { boxShadow: "0 0 0 6px rgba(234, 176, 99, 0)" },
        },
        toastIn: {
          "0%": { opacity: "0", transform: "translateY(14px) scale(0.97)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        stampIn: {
          "0%": { opacity: "0", transform: "scale(1.18) rotate(-4deg)" },
          "100%": { opacity: "1", transform: "scale(1) rotate(-1deg)" },
        },
      },
    },
  },
  plugins: [],
};
