/**
 * Собирает самодостаточные версии прототипов: стили встраиваются внутрь HTML.
 *
 * Нужно для переноса в Figma. Плагин html.to.design умеет принимать код
 * вставкой из буфера, но внешний файл стилей при этом не подгружается —
 * получились бы голые блоки без оформления.
 *
 * Запуск: node scripts/build-figma-files.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const SOURCE = "public/design";
const TARGET = "design-system/figma-import";

mkdirSync(TARGET, { recursive: true });

const css = readFileSync(join(SOURCE, "design.css"), "utf8");

const files = readdirSync(SOURCE)
  .filter((name) => name.endsWith(".html"))
  // index.html — оглавление со ссылками, макетов в нём нет
  .filter((name) => name !== "index.html");

for (const name of files) {
  const html = readFileSync(join(SOURCE, name), "utf8");

  const inlined = html.replace(
    /<link rel="stylesheet" href="design\.css" \/>/,
    `<style>\n${css}\n    </style>`,
  );

  if (inlined === html) {
    console.error(`  ! ${name}: не нашёл подключение стилей, файл пропущен`);
    continue;
  }

  writeFileSync(join(TARGET, name), inlined, "utf8");

  const frames = (html.match(/class="frame-label"/g) ?? []).length;
  console.log(
    `  ${name} → ${frames} экранов, ${Math.round(inlined.length / 1024)} КБ`,
  );
}

console.log(`\nГотово: ${TARGET}`);
