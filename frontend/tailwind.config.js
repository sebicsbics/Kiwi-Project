/** @type {import('tailwindcss').Config} */
module.exports = {
  // NOTE: Update this to include the paths to all files that contain Nativewind classes.
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  // Each weight is its own static font file, so font-medium/semibold/bold select a family, not a fontWeight.
  corePlugins: { fontWeight: false },
  theme: {
    extend: {
      colors: require("./theme/colors.json"),
      fontFamily: {
        sans: ["Inter_400Regular"],
        medium: ["Inter_500Medium"],
        semibold: ["Inter_600SemiBold"],
        bold: ["Inter_700Bold"],
        display: ["SpaceGrotesk_700Bold"],
      },
    },
  },
  plugins: [],
}
