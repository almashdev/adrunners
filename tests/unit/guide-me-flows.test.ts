import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { checkFlows, type Flow } from "@almash/kit/guide-me";
import { FLOWS } from "@/features/guide-me/flows";
import { roleBlocked } from "@/features/staff/nav";

// Guide me step files (0042): whole, only AdRunners' roles, people and portals, and every element a step names is on a
// live screen (a data-guide="..." in the code, kit check.ts, as the Almash site's flows.test.ts).
const ROOT = join(__dirname, "..", "..");
const SRC = join(ROOT, "src");
const KIT = join(ROOT, "node_modules", "@almash", "kit", "src");
const DIR = join(SRC, "features", "guide-me", "flows");
const code = (d: string): string => readdirSync(d).map((f) => { const p = join(d, f); return statSync(p).isDirectory() ? code(p) : /\.tsx?$/.test(f) ? readFileSync(p, "utf8") : ""; }).join("\n");
const flows = readdirSync(DIR).map((f) => JSON.parse(readFileSync(join(DIR, f), "utf8")) as Flow);

describe("Guide me step files", () => {
  it("are whole and every element they name is on a live screen", () => {
    expect(checkFlows(flows, { who: ["admin", "sales", "ops", "finance", "advertiser"], portals: ["staff", "account"], code: code(SRC) + code(join(KIT, "bug-report")), bases: { staff: "", account: "" } })).toEqual([]);
    expect(flows.length).toBeGreaterThanOrEqual(14);
  });
  it("are all in the list a person picks from, and every role has its own work in it", () => {
    expect(FLOWS.map((f) => f.id).sort()).toEqual(flows.map((f) => f.id).sort());
    const of = (who: string) => FLOWS.filter((f) => f.who.includes(who)).map((f) => f.id);
    expect(of("ops")).toEqual(expect.arrayContaining(["ar-plan-run", "ar-assign-route", "ar-check-photos", "ar-print-order"]));
    expect(of("finance")).toEqual(expect.arrayContaining(["ar-record-payment", "ar-match-bank", "ar-prepare-payout"]));
    expect(of("sales")).toEqual(expect.arrayContaining(["ar-claim-lead", "ar-quote-slot"]));
    expect(of("admin")).toContain("ar-change-setting");
    expect(of("advertiser")).toEqual(["ar-advertiser-quote", "ar-advertiser-proof"]);
  });
  it("never start on a page that is closed to the role", () => {
    for (const f of FLOWS) for (const w of f.who) if (w !== "advertiser") expect(roleBlocked(w, String(f.start).split("?")[0]!), `${f.id} for ${w}`).toBe(false);
  });
});
