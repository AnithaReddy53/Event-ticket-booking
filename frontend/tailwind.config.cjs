/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#172033',
        canvas: '#f7f6f2',
        violet: {
          700: '#373264',
          800: '#27234f',
          900: '#171638',
        },
        coral: '#f47861',
      },
      boxShadow: {
        panel: '0 24px 80px rgb(24 28 45 / 10%)',
      },
    },
  },
  plugins: [],
}
