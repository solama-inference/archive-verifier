import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  digest,
  split,
  unpack,
  assemble,
  parseManifest,
  root,
  modelHash,
} from "./src/archive.mjs";

const local = (name) => readFile(new URL("./fixtures/" + name, import.meta.url));
const indexHash = "a0228dbde3fd793efa30626ac166354c8bb2a001df5afb25d85c0a1e074f47bc";

async function mirror(id) {
  const response = await fetch("https://solama.tech/packets/" + id + ".bin", {
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Error("Mirror returned HTTP " + response.status + " for piece " + id);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 255 * 1234) throw Error("Oversized packet bundle");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function main() {
  const { values } = parseArgs({
    options: {
      mirror: { type: "boolean" },
      dir: { type: "string" },
      out: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log("node verify.mjs [--mirror | --dir DIRECTORY] [--out FILE]");
    return;
  }
  if (values.mirror && values.dir !== undefined) throw Error("Select one data source");
  const full = values.mirror || values.dir !== undefined;
  if (!full && values.out !== undefined) throw Error("Writing weights requires a full archive");
  const raw = await local("signatures.json");
  if ((await digest(raw)) !== indexHash) throw Error("Signature index changed");
  const index = JSON.parse(raw);
  const read = async (id) => {
    const bytes = values.mirror
      ? await mirror(id)
      : values.dir !== undefined
        ? await readFile(join(values.dir, id + ".bin"))
        : await local(id + ".bin");
    return split(Uint8Array.from(bytes).buffer);
  };
  const manifest = await parseManifest(
    full ? await unpack(65, await read(65), index[64]) : await local("manifest.json"),
  );
  if (!full) {
    const wires = await read(17);
    const piece = await unpack(17, wires, index[16], manifest);
    console.log(
      "V1 piece 17  |  " + wires.length + " signatures  |  " + piece.length + " bytes",
    );
    console.log("Piece SHA-256  " + (await digest(piece)));
  } else {
    const weights = [];
    for (let id = 1; id <= 64; id++) {
      const part = await unpack(id, await read(id), index[id - 1], manifest);
      if (id <= 61) weights.push(part);
    }
    const data = await assemble(weights);
    if (values.out !== undefined) await writeFile(values.out, data, { flag: "wx" });
    console.log(
      "V1 archive  |  65 pieces  |  " +
        index.flat().length +
        " signatures  |  " +
        data.length +
        " weight bytes",
    );
    console.log("Weights SHA-256  " + modelHash);
  }
  console.log("Manifest SHA-256  " + root);
  console.log("Checked signed bytes. Chain finality was not queried.");
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
