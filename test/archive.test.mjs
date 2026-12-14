import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { split, unpack, parseManifest, digest, assemble } from "../src/archive.mjs";
const fixture = (name) => readFile(new URL("../fixtures/" + name, import.meta.url));
const [bytes, raw, index] = await Promise.all(
  ["17.bin", "manifest.json", "signatures.json"].map(fixture),
);
const manifest = await parseManifest(raw);
const signatures = JSON.parse(index)[16];
const wires = () => split(Uint8Array.from(bytes).buffer);
const check = (items) => unpack(17, items, signatures, manifest);
test("piece 17 matches the signed archive", async () => {
  const result = await check(wires());
  assert.equal(result.length, 104260);
  assert.equal(await digest(result), manifest.parts[16].hash);
});
test("detects a damaged manifest", async () => {
  await assert.rejects(parseManifest(raw.subarray(1)), /manifest/);
});
test("rejects a truncated packet", () =>
  assert.throws(() => split(Uint8Array.from(bytes.subarray(0, -1)).buffer), /Incomplete/));
test("rejects a missing packet", async () =>
  assert.rejects(check(wires().slice(1)), /Missing/));
test("rejects a reordered packet", async () =>
  assert.rejects(check(wires().reverse()), /Signature differs/));
test("rejects a modified payload", async () => {
  const items = wires();
  items[0][301] ^= 1;
  await assert.rejects(check(items), /Invalid signature/);
});
test("rejects an unexpected publisher", async () => {
  const items = wires();
  items[2][69] ^= 1;
  await assert.rejects(check(items), /Unexpected signer/);
});
test("requires all weight pieces", async () => assert.rejects(assemble([]), /61/));
