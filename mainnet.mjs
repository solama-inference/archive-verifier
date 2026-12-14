// Exactly one genesis lookup and two sample lookups. No keys, retries or environment overrides.
import { readFile, appendFile } from "node:fs/promises";
import assert from "node:assert/strict";
const fixture = (name) => readFile(new URL("./fixtures/" + name, import.meta.url));
import { split } from "./src/archive.mjs";
const index = JSON.parse(await fixture("signatures.json"))[16];
const wires = split(Uint8Array.from(await fixture("17.bin")).buffer);
const samples = [0, 104].map((i) => ({
  label: "Piece 17 / packet " + i,
  sig: index[i],
  wire: Buffer.from(wires[i]).toString("base64"),
}));
const endpoint = "https://api.mainnet-beta.solana.com";
async function read(method, params = []) {
  const r = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
  });
  assert(r.ok, "Public RPC unavailable, HTTP " + r.status);
  const reply = await r.json();
  assert(reply.result != null, "No RPC result for " + method);
  return reply.result;
}
const genesis = await read("getGenesisHash");
assert.equal(genesis, "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d", "Wrong cluster");
const report = [
  "## Finalized mainnet sample",
  new Date().toISOString() + " · " + endpoint,
  "",
  "| Sample | Slot | Signed bytes |",
  "| --- | ---: | --- |",
];
for (const { label, sig, slot, wire } of samples) {
  const tx = await read("getTransaction", [
    sig,
    { commitment: "finalized", encoding: "base64", maxSupportedTransactionVersion: 0 },
  ]);
  assert.equal(tx.meta?.err, null, "Transaction failed or metadata missing");
  assert.equal(tx.transaction[1], "base64");
  assert(tx.transaction[0] === wire, "Wire mismatch");
  assert(Number.isSafeInteger(tx.slot) && (!slot || slot === tx.slot), "Slot mismatch");
  report.push(
    "| [" + label + "](https://solscan.io/tx/" + sig + ") | " + tx.slot + " | Match |",
  );
}
report.push(
  "",
  "Scope limited to these two transactions. Results depend on the responding RPC node.",
);
console.log(report.join("\n"));
if (process.env.GITHUB_ACTIONS === "true" && process.env.GITHUB_STEP_SUMMARY)
  await appendFile(process.env.GITHUB_STEP_SUMMARY, report.join("\n") + "\n");
