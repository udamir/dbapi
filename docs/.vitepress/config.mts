import { fileURLToPath } from "node:url";
import { defineConfig } from "vitepress";
export default defineConfig({
  title: "DBAPI",
  description: "Declare, convert and review database APIs",
  themeConfig: {
    nav: [
      { text: "Guide", link: "/guide" },
      { text: "Specification", link: "/spec" },
      { text: "SQL playground", link: "/playground" },
      { text: "Review", link: "/review" },
    ],
    search: { provider: "local" },
    outline: [2, 3],
  },
  vite: { server: { fs: { allow: [fileURLToPath(new URL("../../", import.meta.url))] } } },
});
