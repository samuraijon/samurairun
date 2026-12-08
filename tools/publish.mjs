/**
 * Publish one change: run the gates, commit, push.
 *
 * This is the step the plan makes mandatory after every build or edit. It
 * refuses to commit when the QMS or claims gates fail, re-checks that the
 * pseudonym salt is ignored, and pushes only when an `origin` remote exists.
 *
 * Usage:
 *   npm run publish -- "Commit message"
 *   npm run publish -- "Commit message" --skip-checks
 */
import { execFileSync } from "node:child_process";

const argv = process.argv.slice(2);
const skipChecks = argv.includes("--skip-checks");
const message = argv.filter((a) => !a.startsWith("--")).join(" ").trim();

const run = (cmd, args) => execFileSync(cmd, args, { stdio: "inherit" });
const capture = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
};

/* 1 — nothing that must stay local may be staged */
const salt = "data/parkrun/archive/salt";
if (!capture("git", ["check-ignore", salt])) {
  console.error(`refusing to publish: ${salt} is not ignored`);
  process.exit(2);
}

/* 2 — gates */
if (!skipChecks) {
  run("node", ["tools/qa-qms.mjs"]);
  run("node", ["tools/qa-claims.mjs"]);
  run("node", ["tools/qa-panel.mjs"]);
  run("node", ["tools/qa-courses.mjs"]);
  run("node", ["tools/qa-paper.mjs"]);
}

/* 3 — commit */
run("git", ["add", "-A"]);
const staged = capture("git", ["diff", "--cached", "--name-only"]);
if (!staged) {
  console.log("nothing to publish: working tree clean");
  process.exit(0);
}

const body = message || `Update ${new Date().toISOString().slice(0, 10)}`;
run("git", [
  "commit",
  "-m",
  `${body}\n\nCo-Authored-By: Codebuff <noreply@codebuff.com>`,
]);

/* 4 — push, when a remote exists */
const remote = capture("git", ["remote", "get-url", "origin"]);
if (!remote) {
  console.log(
    "committed locally. No origin remote yet: create github.com/<account>/samurairun, " +
      "then run `git remote add origin <url>` and `npm run publish` again to push.",
  );
  process.exit(0);
}

try {
  run("git", ["push", "-u", "origin", "HEAD:main"]);
  console.log(`pushed to ${remote}`);
} catch {
  console.log(
    `committed locally, but the push to ${remote} failed: this workspace has no git credential. ` +
      "Add GITHUB_TOKEN to the project secrets, or push from a machine that is signed in.",
  );
  process.exit(0);
}
