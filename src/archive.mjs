export const root = "9d9b84d16a6647e5c1a39807c3ab27cafd39df0b762842c81df772567c2f21d1";
export const modelHash = "8da55c99fc19079dfe0ae353384e93682b85e5c589337b151d2cae6239c57bd0";
export const creator = "8YbGGpfJXfnJhRLmWBcSyqwQECr6yvyGFfWFX2UhD3pY";
const program = "noopb9bkMVfRPU8AsbpTUg8AQkHtKwMYZiFUjNRtMmV";
export const genesis = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export const digest = async (bytes) =>
  hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
function check(ok, why) {
  if (!ok) throw Error(why);
}
function unbase58(s) {
  const chars = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  check(typeof s === "string" && s.length > 0 && s.length <= 88, "Invalid signature length");
  let n = 0n;
  for (const c of s) {
    const v = chars.indexOf(c);
    check(v >= 0, "Invalid base58 character");
    n = n * 58n + BigInt(v);
  }
  const bytes = [];
  while (n) {
    bytes.push(Number(n % 256n));
    n /= 256n;
  }
  for (let j = 0; s[j] === "1"; j++) bytes.push(0);
  return Uint8Array.from(bytes.reverse());
}
function join(parts) {
  const data = new Uint8Array(parts.reduce((n, a) => n + a.length, 0));
  let offset = 0;
  for (const bytes of parts) {
    data.set(bytes, offset);
    offset += bytes.length;
  }
  return data;
}
const signer = unbase58(creator),
  noop = unbase58(program);
export async function unpack(id, wires, signatures, manifest) {
  check(
    wires.length === signatures.length && wires.length > 0 && wires.length <= 255,
    "Missing or extra transaction",
  );
  const key = await crypto.subtle.importKey("raw", signer, { name: "Ed25519" }, false, [
    "verify",
  ]);
  const chunks = await Promise.all(
    wires.map(async (wire, j) => {
      // One signature. Legacy message with one payer, one read-only program and a single SPL Noop instruction.
      check(wire.length <= 1232 && wire.length > 210 && wire[0] === 1, "Invalid packet length");
      const sig = wire.subarray(1, 65),
        m = wire.subarray(65);
      check(hex(sig) === hex(unbase58(signatures[j])), "Signature differs from index");
      check(
        hex(m.slice(0, 4)) === "01000102" && hex(m.slice(4, 36)) === hex(signer),
        "Unexpected signer",
      );
      check(
        hex(m.slice(36, 68)) === hex(noop) && hex(m.slice(100, 103)) === "010100",
        "Unexpected program or instruction",
      );
      check(m[103] < 128 || (m[104] > 0 && m[104] < 128), "Invalid compact length");
      const size = m[103] < 128 ? m[103] : (m[103] & 127) + 128 * m[104];
      const d = m.slice(m[103] < 128 ? 104 : 105);
      check(d.length === size && size <= 1041 && size > 41, "Wrong instruction length");
      check(
        hex(d.slice(0, 7)) === "534f4c414d4131" && hex(d.slice(7, 39)) === root,
        "Wrong archive",
      );
      check(d[39] === id && d[40] === j, "Wrong piece or packet number");
      check(
        await crypto.subtle.verify("Ed25519", key, sig, m),
        "Invalid signature at packet " + j,
      );
      return d.slice(41);
    }),
  );
  const data = join(chunks);
  if (id === 65) check((await digest(data)) === root, "Manifest hash mismatch");
  else {
    const spec = manifest.parts[id - 1];
    check(
      spec.id === id && spec.packets === wires.length && spec.bytes === data.length,
      "Size or count mismatch",
    );
    check((await digest(data)) === spec.hash, "Piece hash mismatch");
  }
  return data;
}
export async function parseManifest(data) {
  check((await digest(data)) === root, "Unexpected manifest SHA-256");
  const manifest = JSON.parse(new TextDecoder().decode(data));
  check(manifest.model === modelHash && manifest.parts.length === 64, "Wrong model");
  return manifest;
}
export function split(data) {
  const v = new DataView(data),
    wires = [];
  for (let i = 0; i < data.byteLength; ) {
    check(i + 2 <= data.byteLength, "Incomplete packet length");
    const n = v.getUint16(i, true);
    i += 2;
    check(n > 0 && i + n <= data.byteLength, "Incomplete transaction bundle");
    wires.push(new Uint8Array(data, i, n));
    i += n;
  }
  return wires;
}
export async function assemble(pieces) {
  check(pieces.length === 61, "Expected 61 weight pieces");
  const data = join(pieces);
  check(data.length === 6359808 && (await digest(data)) === modelHash, "Weight hash mismatch");
  return data;
}
