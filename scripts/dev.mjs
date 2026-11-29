// Runs the API (port 4000) and the web app (port 3000) together. Ctrl+C stops both.
import { spawn } from "node:child_process";

const isWindows = process.platform === "win32";
const jobs = [
  { name: "backend ", color: "\x1b[36m", command: "npm run dev -w backend" },
  { name: "frontend", color: "\x1b[35m", command: "npm run dev -w frontend" },
];
const children = [];
let stopping = false;

function relay(stream, job, out) {
  let pending = "";
  stream.on("data", (chunk) => {
    pending += chunk.toString();
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() ?? "";
    for (const line of lines) out.write(`${job.color}[${job.name}]\x1b[0m ${line}\n`);
  });
}

function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      if (isWindows) child.kill();
      else process.kill(-child.pid, "SIGTERM");
    } catch { /* already exited */ }
  }
  setTimeout(() => process.exit(code), 500);
}

for (const job of jobs) {
  const child = spawn(job.command, { shell: true, detached: !isWindows, stdio: ["ignore", "pipe", "pipe"] });
  children.push(child);
  relay(child.stdout, job, process.stdout);
  relay(child.stderr, job, process.stderr);
  child.on("exit", (code) => {
    if (stopping) return;
    console.error(`${job.name.trim()} stopped (exit ${code ?? "?"}); stopping the other process too.`);
    stop(code ?? 1);
  });
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
