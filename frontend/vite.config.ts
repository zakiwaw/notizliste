import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relativer Basispfad: die App läuft auf Vercel, GitHub Pages und in Unterordnern gleichermaßen
  base: "./",
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { outDir: "build", emptyOutDir: true, target: ["es2020", "safari14"] },
  server: { host: true, allowedHosts: true },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
