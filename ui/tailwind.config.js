/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        teal: {
          500: '#0D9488',
          600: '#0F766E',
        },
        amber: {
          500: '#D97706',
          600: '#B45309',
        },
        rose: {
          500: '#E11D48',
          600: '#BE123C',
        }
      }
    },
  },
  plugins: [],
}
