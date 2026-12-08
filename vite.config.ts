import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * The cloud preview host changes when the VM is recreated, so it is supplied
 * per process through PREVIEW_HOSTNAMES (comma separated). Only exact hosts are
 * allowed — never a wildcard.
 */
const envHosts = (process.env.PREVIEW_HOSTNAMES ?? "")
  .split(",")
  .map((h) => h.trim())
  .filter(Boolean);

const allowedHosts = Array.from(
  new Set([
    "9xoie1o1mk-3000.agent37.app",
    "pv-ad8fbc91c37f-agent37-e9dc6478-67be-4291-b4b1-6591be324c0d.freebuff.site",
    ...envHosts,
  ]),
);

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    allowedHosts,
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts,
  },
  build: {
    target: "es2022",
  },
});
