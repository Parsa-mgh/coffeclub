/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cream: {
          50: "#FDF9F3",
          100: "#F9F1E5",
          200: "#F0E3CE",
        },
        brown: {
          50: "#F4EEE8",
          100: "#E5D7C5",
          200: "#C8AB8A",
          300: "#A9835C",
          400: "#8B6B4A",
          500: "#6F5238",
          600: "#57402C",
          700: "#423021",
          800: "#2E2117",
          900: "#1C1410",
        },
        accent: {
          500: "#C89B5A",
          600: "#A97E3F",
        },
        success: {
          500: "#4A7C59",
        },
        warning: {
          500: "#C98A3D",
        },
        error: {
          500: "#B5484D",
        },
      },
      fontFamily: {
        sans: ["Vazirmatn", "Tahoma", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
};
