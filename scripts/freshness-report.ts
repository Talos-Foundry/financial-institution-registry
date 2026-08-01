import { loadPolicy } from "../src/config.ts";
import { loadRecords } from "../src/records.ts";
import { byCodePoint } from "../src/text.ts";

/**
 * Advisory report, run on a schedule rather than on every pull request.
 *
 * Ordinary contributions must not fail because a record aged out overnight, so
 * this only reports. The hard freshness limit still fails pull requests through
 * `npm run validate`.
 */
const policy = loadPolicy();
const now = Date.now();
const { records } = loadRecords();

const aging = records
  .filter(({ record }) => record.status === "active")
  .map(({ record, relativePath }) => {
    const verifiedAt = Date.parse(`${record.lastVerifiedAt}T00:00:00.000Z`);
    const ageDays = Math.floor((now - verifiedAt) / 86_400_000);
    return { id: record.id, relativePath, ageDays };
  })
  .filter((entry) => Number.isFinite(entry.ageDays) && entry.ageDays > policy.freshness.advisoryWarnDays)
  .sort((a, b) => b.ageDays - a.ageDays || byCodePoint(a.id, b.id));

if (aging.length === 0) {
  console.log(
    `freshness: every active record was verified within ${policy.freshness.advisoryWarnDays} days.`,
  );
} else {
  console.log(
    `freshness: ${aging.length} active record(s) verified more than ${policy.freshness.advisoryWarnDays} days ago ` +
      `(hard limit ${policy.freshness.hardFailDays} days)\n`,
  );
  for (const entry of aging) {
    const overdue = entry.ageDays > policy.freshness.hardFailDays ? "  <- OVER HARD LIMIT" : "";
    console.log(`  ${String(entry.ageDays).padStart(5)}d  ${entry.relativePath}${overdue}`);
  }
}
