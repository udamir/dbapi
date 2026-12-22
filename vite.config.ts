import { defineConfig } from "vite-plus";
export default defineConfig({
  pack: [
    {
      entry: ["src/index.ts"],
      format: ["esm", "cjs"],
      platform: "node",
      target: "node24",
      dts: true,
      sourcemap: false,
    },
    {
      entry: { dbapi: "bin/dbapi.cjs" },
      format: ["cjs"],
      platform: "node",
      target: "node24",
      dts: false,
      clean: false,
      sourcemap: false,
    },
  ],
  test: { include: ["test/**/*.test.ts"] },
});
