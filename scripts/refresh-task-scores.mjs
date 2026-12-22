// Refresh the benchmark snapshot shipped with APEX (plugins/apex/core/task-scores.mjs).
//
//   node scripts/refresh-task-scores.mjs [--ids claude-opus-5-6,claude-sonnet-5-6,...]
//
// A running APEX reads the same public pages itself once a day; this only renews the
// copy a first start uses before that. Run it before a release.
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  pageUrl,
  parseReleasePage,
  joinPages,
} from "../plugins/apex/core/aa-pages.mjs";
import { TASK_SCORES } from "../plugins/apex/core/task-scores.mjs";

const out = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../plugins/apex/core/task-scores.mjs",
);
const i = process.argv.indexOf("--ids");
const ids =
  i > 0
    ? process.argv[i + 1].split(",")
    : [
        ...new Set(
          Object.keys(TASK_SCORES.models).map((s) =>
            s.replace(/-(low|medium|high|xhigh)$/, ""),
          ),
        ),
      ];
const pages = [];
for (const id of ids) {
  const r = await fetch(pageUrl(id), {
    headers: { "user-agent": "apex-router benchmark refresh" },
  });
  const page = r.ok ? parseReleasePage(await r.text(), id) : null;
  console.log(
    id,
    page
      ? "v" +
          page.version +
          " · " +
          Object.keys(page.models).length +
          " efforts"
      : "not read (HTTP " + r.status + ")",
  );
  pages.push(page);
}
const snapshot = joinPages(pages, Date.now());
if (!snapshot || pages.some((p) => !p)) {
  console.error("A page could not be read; snapshot left as it was.");
  process.exit(1);
}
await writeFile(
  out,
  "// Benchmark rows from Artificial Analysis' public model pages, written by\n" +
    "// scripts/refresh-task-scores.mjs. Used until the first daily refresh.\n" +
    "export const TASK_SCORES = Object.freeze(" +
    JSON.stringify(
      {
        version: snapshot.version,
        at: snapshot.at,
        capturedAt: new Date(snapshot.at).toISOString().slice(0, 10),
        source: "https://artificialanalysis.ai/models/<id>",
        models: snapshot.models,
      },
      null,
      2,
    ) +
    ");\n",
);
console.log("wrote", path.relative(process.cwd(), out));
