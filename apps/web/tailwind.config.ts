import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#60a5fa",
          500: "#3b82f6",
          400: "#60a5fa",
          300: "#93c5fd",
          200: "#bfdbfe",
          100: "#dbeafe",
        },
        dark: {
          DEFAULT: "#121212",
          surface: "#18181b",
        },
        light: {
          DEFAULT: "#fafafa",
          surface: "#ffffff",
        },
      },
    },
  },
  plugins: [],
};

export default config;
