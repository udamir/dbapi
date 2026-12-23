import { fileURLToPath } from "node:url";
import { defineConfig } from "vitepress";
export default defineConfig({
  base: process.env.DOCS_BASE ?? "/",
  title: "DBAPI",
  description: "Declare, validate and convert database APIs",
  themeConfig: {
    nav: [
      { text: "Guide", link: "/guide" },
      { text: "Examples", link: "/examples" },
      { text: "Specification", link: "/spec" },
      { text: "Adapters", link: "/adapters" },
      { text: "Migrations", link: "/migrations" },
      { text: "Playground", link: "/playground" },
      { text: "Compatibility", link: "/compatibility" },
    ],
    search: { provider: "local" },
    outline: [2, 3],
  },
  vite: { server: { fs: { allow: [fileURLToPath(new URL("../../", import.meta.url))] } } },
});
