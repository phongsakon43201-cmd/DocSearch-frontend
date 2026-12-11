import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Keep local fonts as same-origin files so strict font-src 'self' works.
    assetsInlineLimit: 0,
    sourcemap: false,
  },
});
