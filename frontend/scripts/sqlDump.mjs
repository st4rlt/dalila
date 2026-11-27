// Minimal reader for the phpMyAdmin dump data/afi.sql.
// Parses `INSERT INTO \`table\` (cols) VALUES (...),(...);` statements into row objects.
// Used only by build-time scripts; never shipped to the browser.
import { readFileSync } from "node:fs";

export function readTables(sqlPath, wanted) {
  const sql = readFileSync(sqlPath, "utf8");
  const out = Object.fromEntries(wanted.map((t) => [t, []]));
  const re = /INSERT INTO `(\w+)` \(([^)]*)\) VALUES\s*/g;
  let m;
  while ((m = re.exec(sql))) {
    const table = m[1];
    const cols = m[2].split(",").map((c) => c.trim().replace(/`/g, ""));
    const { rows, end } = parseValues(sql, re.lastIndex);
    re.lastIndex = end;
    if (!(table in out)) continue;
    for (const r of rows) out[table].push(Object.fromEntries(cols.map((c, i) => [c, r[i]])));
  }
  return out;
}

function parseValues(s, i) {
  const rows = [];
  for (;;) {
    while (/\s/.test(s[i])) i++;
    if (s[i] !== "(") break;
    i++;
    const row = [];
    for (;;) {
      while (s[i] === " ") i++;
      if (s[i] === "'") {
        let v = "";
        i++;
        for (;;) {
          const c = s[i];
          if (c === "\\") { v += unescape(s[i + 1]); i += 2; continue; }
          if (c === "'" && s[i + 1] === "'") { v += "'"; i += 2; continue; }
          if (c === "'") { i++; break; }
          v += c; i++;
        }
        row.push(v);
      } else {
        let j = i;
        while (s[j] !== "," && s[j] !== ")") j++;
        const raw = s.slice(i, j).trim();
        row.push(raw === "NULL" ? null : Number(raw));
        i = j;
      }
      while (s[i] === " ") i++;
      if (s[i] === ",") { i++; continue; }
      if (s[i] === ")") { i++; break; }
    }
    rows.push(row);
    while (/\s/.test(s[i])) i++;
    if (s[i] === ",") { i++; continue; }
    if (s[i] === ";") { i++; break; }
  }
  return { rows, end: i };
}

function unescape(c) {
  return { n: "\n", r: "\r", t: "\t", 0: "\0" }[c] ?? c;
}
