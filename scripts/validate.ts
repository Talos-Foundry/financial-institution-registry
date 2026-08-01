import { formatIssues, validateAll } from "../src/validate.ts";

const issues = validateAll();
const errors = issues.filter((issue) => issue.level === "error");
const warnings = issues.length - errors.length;

if (issues.length > 0) console.log(formatIssues(issues));

console.log(
  `\nvalidate: ${errors.length} error${errors.length === 1 ? "" : "s"}, ` +
    `${warnings} warning${warnings === 1 ? "" : "s"}`,
);

process.exitCode = errors.length > 0 ? 1 : 0;
