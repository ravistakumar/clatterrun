// Shared by the command line and the MCP server: test a recipe and save it as a page.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseRecipe } from "./core/recipe.js";
import { check } from "./core/check.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
export const fileName = (name) => name.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "machine";

export function machinePage(recipe) {
  const page = fs.readFileSync(path.join(root, "clatterrun.html"), "utf8");
  const data = `<script type="application/json" id="machine-recipe">${JSON.stringify(recipe).replace(/</g, "\\u003c")}</script>\n`;
  const at = page.lastIndexOf('<script type="module">');
  return page.slice(0, at) + data + page.slice(at);
}

// Writes <name>.html if the machine works. An existing file is never replaced: the next
// machine with the same name gets a number.
export function saveMachine(input, folder) {
  const recipe = parseRecipe(input), report = { name: recipe.name, ...check(recipe) };
  if (!report.works) return report;
  fs.mkdirSync(folder, { recursive: true });
  const base = path.join(folder, fileName(recipe.name));
  let file = `${base}.html`;
  for (let i = 2; fs.existsSync(file); i++) file = `${base}-${i}.html`;
  fs.writeFileSync(file, machinePage(recipe), { flag: "wx" });
  return { ...report, html: file };
}
