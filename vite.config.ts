import { defineConfig } from "vite";
import { readFileSync } from "node:fs";

export default defineConfig({
  plugins: [{
    name: "shell",
    transformIndexHtml: (html) =>
      html.replace("<!--HEAD-->", readFileSync("src/client/shell/head.html", "utf8")).replace("<!--BODY-->", readFileSync("src/client/shell/body.html", "utf8")),
  }],
});
