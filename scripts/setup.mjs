// Splits the root .env.example into backend/.env and frontend/.env.local.
// Never overwrites a file that already exists. Secrets are generated fresh.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

const marker = "# ===== frontend (.env.local) =====";
const example = readFileSync(".env.example", "utf8");
const at = example.indexOf(marker);
if (at === -1) throw new Error(`Marker line not found in .env.example: ${marker}`);
const backendPart = example.slice(0, at).trimEnd() + "\n";
const frontendPart = example.slice(at + marker.length).replace(/^\r?\n/, "").trimEnd() + "\n";

const secret = () => randomBytes(48).toString("base64");
const backendText = backendPart
  .replace(/^COOKIE_SECRET=.*$/m, () => `COOKIE_SECRET=${secret()}`)
  .replace(/^CRON_SECRET=.*$/m, () => `CRON_SECRET=${secret()}`);

function writeOnce(path, text, note) {
  if (existsSync(path)) { console.log(`${path} already exists, left untouched.`); return; }
  writeFileSync(path, text);
  console.log(`Created ${path}${note}`);
}
writeOnce("backend/.env", backendText, " with fresh secrets. Check DATABASE_URL, ADMIN_EMAIL and ADMIN_PASSWORD.");
writeOnce("frontend/.env.local", frontendPart, ".");
