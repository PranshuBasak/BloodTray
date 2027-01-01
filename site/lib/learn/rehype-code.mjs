// Colours the code of the course while the page is built. Blood is too young for shiki to know it, so its
// grammar comes from the language's own repository (editors/textmate, MIT).
import { readFileSync } from "node:fs";
import rehypePrettyCode from "rehype-pretty-code";
import { createHighlighter } from "shiki";

const blood = { ...JSON.parse(readFileSync(new URL("./blood.tmLanguage.json", import.meta.url), "utf8")), name: "blood" };

export default function rehypeCode() {
  return rehypePrettyCode({
    theme: "github-dark-default",
    keepBackground: false,
    defaultLang: "text",
    getHighlighter: (options) => createHighlighter({ ...options, langs: [blood, "rust", "cpp", "powershell", "bash", "json"] }),
  });
}
