/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        teak: {
          700: '#6B3E26',
          800: '#532F1C',
          900: '#3B2113',
        },
        parchment: '#FDF6E3',
        gold: '#F59E0B',
      },
      fontFamily: {
        display: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
