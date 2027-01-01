/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#0b0d12',
          900: '#12151e',
          850: '#171b26',
          800: '#1d2230',
          700: '#272e40',
          600: '#343d54',
        },
        accent: {
          500: '#3b82f6',
          400: '#60a5fa',
          600: '#2563eb',
        },
      },
    },
  },
  plugins: [],
};
