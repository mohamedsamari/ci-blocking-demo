// Helper for the AI review workflow.
//   node ai-review.mjs prepare <raw.diff> <numbered.diff>
//   node ai-review.mjs comment <raw-output.txt> <comment.md>
import { readFileSync, writeFileSync } from "node:fs";

const [mode, input, output] = process.argv.slice(2);
const text = readFileSync(input, "utf8");

// Add the real line number of the new file in front of each diff line,
// so the model does not have to count lines itself.
function prepare(diff) {
  let line = 0;
  let inHunk = false;
  return diff
    .split("\n")
    .map((l) => {
      if (l.startsWith("diff --git")) inHunk = false;
      const hunk = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
      if (hunk) {
        line = Number(hunk[1]);
        inHunk = true;
        return l;
      }
      if (!inHunk || l.startsWith("\\")) return l;
      if (l.startsWith("-")) return `     ${l}`;
      if (l.startsWith("+") || l.startsWith(" ")) return `${String(line++).padStart(4)} ${l}`;
      return l;
    })
    .join("\n");
}

// The model output is untrusted: keep it on one line, and remove
// what could create mentions, links, HTML or a broken table in the comment.
function clean(value, max = 800) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .replace(/[`|<>\[\]]/g, " ")
    .replace(/@/g, "(at)")
    .replace(/https?:\/\//gi, "")
    .trim()
    .slice(0, max);
}

// Returns the review object, or null if the answer is not valid.
// The model may write text with { } around the JSON, so try every possible
// start and end, and keep the last object that has a "findings" list.
function parse(raw) {
  let review = null;
  for (let start = raw.indexOf("{"); start >= 0; start = raw.indexOf("{", start + 1)) {
    for (let end = raw.lastIndexOf("}"); end > start; end = raw.lastIndexOf("}", end - 1)) {
      try {
        const value = JSON.parse(raw.slice(start, end + 1));
        if (Array.isArray(value.findings)) review = value;
        break;
      } catch {
        // Not valid JSON: try a shorter text.
      }
    }
  }
  return review;
}

function comment(raw) {
  const model = clean(process.env.MODEL, 80);
  const out = ["<!-- ai-security-review -->", "### AI security review (test)", ""];
  const review = parse(raw);
  if (!review) {
    out.push("The AI review did not return a valid result. **This does not mean the code is safe.** See the job log.");
  } else {
    const rank = { critical: 0, warning: 1, suggestion: 2 };
    const findings = review.findings
      .filter((f) => f && typeof f === "object")
      .sort((a, b) => (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3));
    if (findings.length === 0) out.push("No security issue reported.");
    for (const f of findings.slice(0, 10)) {
      out.push(`**${clean(f.severity, 20)}** \`${clean(f.file, 150)}:${Number(f.line) || "?"}\` ${clean(f.title, 120)}`);
      out.push(`- Why: ${clean(f.why)}`);
      out.push(`- Fix: ${clean(f.fix)}`, "");
    }
    if (findings.length > 10) out.push(`... and ${findings.length - 10} more (see the job log)`);
  }
  out.push("", `_Model: ${model}. Advice only: this review never blocks the merge and can be wrong._`);
  return out.join("\n") + "\n";
}

if (mode === "prepare") writeFileSync(output, prepare(text));
else if (mode === "comment") writeFileSync(output, comment(text));
else throw new Error(`Unknown mode: ${mode}`);
