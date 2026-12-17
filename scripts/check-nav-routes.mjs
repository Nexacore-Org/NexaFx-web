import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const navPath = path.join(root, "lib/navigation.ts");
const appDashboard = path.join(root, "app/(dashboard)");

const navSource = fs.readFileSync(navPath, "utf8");
const hrefs = [...navSource.matchAll(/href:\s*"([^"]+)"/g)].map((m) => m[1]);

const missing = [];
for (const href of hrefs) {
  const route = href.replace(/^\//, "");
  const pagePath = path.join(appDashboard, route === "dashboard" ? "dashboard/page.tsx" : `${route}/page.tsx`);
  if (!fs.existsSync(pagePath)) {
    missing.push({ href, expected: path.relative(root, pagePath) });
  }
}

if (missing.length > 0) {
  console.error("Missing dashboard route pages for nav items:");
  for (const m of missing) {
    console.error(`- ${m.href} -> ${m.expected}`);
  }
  process.exit(1);
}

console.log(`OK: ${hrefs.length} nav routes have matching pages.`);
