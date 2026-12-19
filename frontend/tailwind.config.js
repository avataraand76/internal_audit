/** @type {import('tailwindcss').Config} */
// Giống trang Tiện ích nội bộ: tiền tố tw- để không đụng class của Bootstrap
module.exports = {
  prefix: "tw-",
  corePlugins: {
    preflight: false,
  },
  content: ["./public/index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {},
  },
  plugins: [],
};
