/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cinematic: {
          light: '#65E4CF',
          // Defaults to BuyTree teal; a shop's storefront sets --brand-dark to its own colour.
          dark: 'rgb(var(--brand-dark, 5 99 99) / <alpha-value>)',
          bgLight: '#e4e4e7',
          bgDark: '#09090b',
        }
      },
      fontFamily: {
        cinematic: ['Inter', 'sans-serif'], // Assuming Inter for now, can be updated to Outfit/Helvetica
      }
    },
  },
  plugins: [],
}

