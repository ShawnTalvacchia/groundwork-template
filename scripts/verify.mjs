#!/usr/bin/env node
/**
 * `npm run verify` — the build, plus the gate the build deliberately isn't.
 *
 * Two audiences, one alarm:
 *
 *   `next build`  WARNS and PASSES. A drifted doc format is a record defect,
 *                 not a compile error, and failing the build would block you
 *                 mid-edit or take a deploy down over a markdown heading. That
 *                 is the "WARN, never fail" rule in lib/derivation.ts, and it
 *                 is unchanged.
 *   `verify`      GATES. It reads the alarms back after the build and exits
 *                 non-zero, listing each one.
 *
 * Why a gate at all: a check that reports into a build exiting 0 stops nobody.
 * A drifted doc format fails silently by nature — the parser returns partial
 * output and the page renders hollow — so the alarm is the only signal, and an
 * alarm nobody hears is not a check. Running it here binds it to a moment that
 * already fires, instead of to somebody remembering to grep a build log.
 *
 * Run this before you push. `npm run check` (typecheck + lint) covers the code;
 * this covers the record.
 *
 * One more gate, run BEFORE the build starts: every .svg this repo serves as a
 * file — app/icon.svg, anything under public/ — must parse as STRICT XML,
 * because that is how a browser reads image/svg+xml. A single `--` inside a
 * comment is enough to make the file undecodable and the favicon vanish from
 * every page, silently: the same markup inlined into HTML by a component
 * parses fine (the HTML parser is lenient), so nothing inside the app ever
 * fails. Only the strict path fails, and this is the one place that walks it.
 * `next build` does not.
 *
 * And one run AFTER it: it starts the build it just made and asks for the
 * record without the password, in every way it knows to write `/system`. The
 * gate once tested the address as typed while the host decoded it first, so
 * `/%73ystem` served everything, and every check here was green.
 *
 *   npm run verify -- https://your-site     asks a deployed site, and builds nothing
 *
 * Run that after a deploy that touches the gate. It is the half that counts: a
 * host decodes addresses in its own way, and some that answer 404 on a local
 * server have served the record on the real one.
 */

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { SaxesParser } from "saxes";

/** Ways to write `/system`. A browser tidies most of them up before it asks; a
 *  script does not have to. Add one the day somebody finds one. */
const SPELLINGS = [
  "/system", "/SYSTEM", "/%73ystem", "/s%79stem", "/syste%6d", "/%53ystem", "/%73%79%73%74%65%6d",
  "//system", "//%73ystem", "/%2fsystem", "/%2f%73ystem", "/%5csystem", "/%5c%73ystem",
  "/\\system", "/\\/system", "/\\%73ystem", "/x/..\\system", "/x/..%5csystem",
  "/./system", "/x/../system", "/./%73ystem", "/x/../%73ystem", "/%2e/system", "/x/%2e%2e/%73ystem",
  "/x/..%2fsystem", "/x/..%2f%73ystem", "/x/%2e%2e%2fsystem", "/x%2f..%2fsystem",
  "/_next/static/../../%73ystem", "/_next/static/..%2f..%2fsystem", "/_next/static/%2e%2e%2f%2e%2e%2f%73ystem",
  "/_next/image/..%2f..%2fsystem", "/_next/data/x/%73ystem", "/%5fnext/static/..%2f..%2fsystem",
  "/%2573ystem", "/%252fsystem", "/%73ystem%00", "/%73ystem%20", "/%20system", "/%09system",
  "/%73ystem;x", "/%73ystem%3Fx", "/%73ystem%23x", "/%73ystem%2f", "/%E0%A4%A", "/%EF%BD%93ystem",
];

/** What to ask for at each: the hub, a page, a doc and the inspector's feed. */
const PAGES = ["", "/roadmap", "/docs/decisions.md", "/inspector.json"];

/** And the ways a router fetches those for itself, which some hosts answer and
 *  others do not. */
const PAYLOADS = ["/", ".rsc", "/roadmap.rsc", "/roadmap?_rsc=1", ".segments/_full.segment.rsc", "/roadmap.segments/_full.segment.rsc"];

/** The dashboard's own class names, or the feed's own key. Found in any answer,
 *  the record got out, whatever the status says: a 404 can carry a whole page
 *  in its source. */
const RECORD = /\bsys-[a-z]|"uiRules":/;

/** One request with the address sent exactly as written, which `fetch` would
 *  tidy. `status` is 0 when nothing answered. */
function ask(origin, address, { method = "GET", headers = {}, body } = {}) {
  const { protocol, hostname, port, host } = new URL(origin);
  const { request } = protocol === "https:" ? https : http;
  return new Promise((resolve) => {
    const failed = () => resolve({ status: 0, headers: {}, body: "" });
    const req = request({ hostname, port, path: address, method, headers: { host, ...headers }, timeout: 20_000 }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: text }));
      res.on("error", failed);
    });
    req.on("error", failed);
    req.on("timeout", () => req.destroy());
    req.end(body);
  });
}

/** The verdict of a host's own firewall, when it answered in the site's place.
 *  `deny` is about the address, and closes it. `challenge` is about whoever is
 *  asking: a burst of requests can look like an attack, and then every address
 *  gets a checkpoint page. That is no closed gate, so it must never count as one. */
const firewall = ({ status, headers }) =>
  status === 429 ? "challenge" : (headers["x-vercel-mitigated"] ?? headers["cf-mitigated"]);

const takenForAttack = (origin) =>
  new Error(`${origin} takes these requests for an attack. Wait a few minutes, then run it again.`);

/** Whether asking for an address ends in the record, up to three redirects on.
 *  Throws when nobody answered, because silence is not a closed gate. */
async function reachesRecord(origin, address, cookie) {
  const headers = { ...(cookie && { cookie }), ...(address.includes("_rsc=") && { rsc: "1" }) };
  let at = address;
  for (let hop = 0; hop <= 3; hop++) {
    const answer = await ask(origin, at, { headers });
    if (answer.status === 0) throw new Error(`${origin} did not answer at ${at}`);
    if (firewall(answer) === "challenge") throw takenForAttack(origin);
    if (RECORD.test(answer.body)) return true;
    const to = answer.headers.location;
    if (!to) return false;
    at = /^https?:/.test(to) ? to.replace(/^https?:\/\/[^/]*/, "") || "/" : to;
  }
  return false;
}

/** Every address that hands over the record with no password. A deployed site is
 *  asked a few at a time, a server of our own all at once. */
async function openAddresses(origin, atOnce = 24) {
  const queue = SPELLINGS.flatMap((spelling) => [...PAGES, ...PAYLOADS].map((page) => spelling + page));
  const open = [];
  const worker = async () => {
    for (let address = queue.shift(); address !== undefined; address = queue.shift()) {
      if (await reachesRecord(origin, address)) open.push(address);
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
  return open.sort();
}

function reportOpen(where, open) {
  console.error(`\nverify: FAILED — ${where} hands over the record with no password, at ${open.length} addresses:`);
  for (const address of open.slice(0, 12)) console.error(`  · ${address}`);
  if (open.length > 12) console.error(`  · and ${open.length - 12} more`);
}

/** The gate on a deployed site. */
async function verifySite(site) {
  const { origin } = new URL(site);
  const open = await openAddresses(origin, 6);
  // Anyone can open the home page, unless the host has started refusing us everything.
  if (firewall(await ask(origin, "/"))) throw takenForAttack(origin);
  if (open.length > 0) {
    reportOpen(origin, open);
    console.error("\nIf that deploy sets SYSTEM_GATE=off, it is meant to. If not, the fix belongs in proxy.ts.");
    return 1;
  }
  console.log(`verify: ${origin} keeps the record behind the gate, asked ${SPELLINGS.length} ways.`);
  return 0;
}

/** Serves the build just made on a port of its own, and hands its origin over. */
async function withServer(env, run) {
  const port = await new Promise((resolve) => {
    const probe = http.createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
  const server = spawn("next", ["start", "-H", "127.0.0.1", "-p", String(port)], {
    env: { ...process.env, NEXT_DIST_DIR: ".next-verify", SYSTEM_GATE: "", SYSTEM_PASSWORD: "", ...env },
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  try {
    const origin = `http://127.0.0.1:${port}`;
    for (let tries = 0; (await ask(origin, "/system")).status === 0; tries++) {
      if (tries === 60) throw new Error("the build did not start");
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return await run(origin);
  } finally {
    server.kill();
  }
}

/** The gate on the build just made: shut while nobody has decided, shut without
 *  the password, and open with it. The last is what proves the other two are
 *  looking for the right thing. */
async function verifyGate() {
  const password = randomUUID();
  const undecided = withServer({}, openAddresses);
  const locked = withServer({ SYSTEM_PASSWORD: password }, async (origin) => {
    const signIn = await ask(origin, "/system", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: `k=${password}`,
    });
    const cookie = String(signIn.headers["set-cookie"] ?? "").split(";")[0];
    const shut = [];
    for (const page of PAGES) if (!(await reachesRecord(origin, `/system${page}`, cookie))) shut.push(`/system${page}`);
    return { shut, open: await openAddresses(origin) };
  });
  await Promise.allSettled([undecided, locked]); // both servers stopped, whatever either one found
  const undecidedOpen = await undecided;
  const { shut, open } = await locked;

  if (undecidedOpen.length > 0) reportOpen("a deploy that sets neither variable", undecidedOpen);
  if (open.length > 0) reportOpen("a deploy with a password", open);
  if (shut.length > 0) {
    console.error(`\nverify: FAILED — the right password does not open ${shut.join(", ")}`);
    console.error("Until it does, this check cannot tell a closed gate from a page it no longer recognises.");
  }
  if (undecidedOpen.length + open.length + shut.length > 0) return 1;
  console.log(`verify: the gate holds, asked ${SPELLINGS.length} ways, and the password opens it.`);
  return 0;
}

/** Not knowing fails too. */
function unchecked(err) {
  console.error(`\nverify: FAILED — the gate could not be checked: ${err.message}`);
  return 1;
}

const site = process.argv[2];
if (site) process.exit(await verifySite(site).catch(unchecked));

/** Directories whose .svg files are served as files, and so parsed strictly. */
const SVG_ROOTS = ["app", "public"];

/** Every .svg under the served roots, walked in full — an icon can sit in any
 *  route segment (`app/blog/icon.svg`), not only at the top. */
function servedSvgs(dir) {
  let out = [];
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out; // no such root here — public/ is optional
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(servedSvgs(p));
    else if (e.isFile() && e.name.endsWith(".svg")) out.push(p);
  }
  return out;
}

/** The parse error for a file, as `line:col: message`, or null when it is
 *  well-formed. saxes is a well-formedness parser, not a lenient one: it
 *  rejects `--` in a comment, which is the case this exists for and which
 *  some validators wave through. */
function svgError(file) {
  let error = null;
  const parser = new SaxesParser();
  parser.on("error", (err) => {
    error ??= err.message;
  });
  parser.write(readFileSync(file, "utf8")).close();
  return error;
}

const broken = SVG_ROOTS.flatMap(servedSvgs)
  .map((file) => [file, svgError(file)])
  .filter(([, err]) => err !== null);
if (broken.length > 0) {
  console.error(
    `verify: FAILED — ${broken.length} served SVG${broken.length === 1 ? "" : "s"} not well-formed XML (a browser reads image/svg+xml strictly, so the file is undecodable):`,
  );
  for (const [file, err] of broken) console.error(`  · ${file} — ${err}`);
  console.error("\nFix the markup before building; a `--` inside a comment is the usual cause.");
  process.exit(1);
}

const ALARM = "DRIFT [system-surface]";

const child = spawn("next", ["build", "--webpack"], {
  env: { ...process.env, NEXT_DIST_DIR: ".next-verify" },
  stdio: ["inherit", "pipe", "pipe"],
  shell: process.platform === "win32",
});

const alarms = [];
/** Tee the build's output through untouched, keeping the alarm lines. */
const watch = (stream, out) => {
  let buf = "";
  stream.on("data", (chunk) => {
    out.write(chunk);
    buf += chunk;
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      const i = line.indexOf(ALARM);
      if (i !== -1) alarms.push(line.slice(i + ALARM.length).trim());
    }
  });
};
watch(child.stdout, process.stdout);
watch(child.stderr, process.stderr);

child.on("exit", (code, signal) => {
  if (code !== 0 || signal) {
    process.exit(code ?? 1);
  }
  if (alarms.length === 0) {
    console.log("\nverify: build clean, no drift alarms on your record.");
    verifyGate().catch(unchecked).then(process.exit);
    return;
  }
  // Deduped: every /system page evaluates the invariants, so one drifted doc
  // prints once per page. The record has one defect, not thirty.
  const unique = [...new Set(alarms)];
  console.error(
    `\nverify: FAILED — ${unique.length} drift alarm${unique.length === 1 ? "" : "s"} on your record:`,
  );
  for (const a of unique) console.error(`  · ${a}`);
  console.error("\nFix the doc, or change spec + parser deliberately — never one without the other.");
  process.exit(1);
});
