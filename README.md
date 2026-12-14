![SOLAMA AI — Archive Verifier](docs/header.svg)

[![verify](https://github.com/solama-inference/archive-verifier/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/solama-inference/archive-verifier/actions/workflows/verify.yml) [![mainnet](https://github.com/solama-inference/archive-verifier/actions/workflows/mainnet.yml/badge.svg?branch=main)](https://github.com/solama-inference/archive-verifier/actions/workflows/mainnet.yml) · [MIT](LICENSE) · [Releases](https://github.com/solama-inference/archive-verifier/releases)

Reconstruct the original V1 model weights from signed Solana transactions. The verifier checks the publisher, the instruction format, the location of each packet and the SHA-256 of each assembled piece.

[Archive](https://solama.tech) · [Packet format](FORMAT.md) · [Example transaction](https://solscan.io/tx/2FUhnkQHvWUUYDdGXvf8LzVftecn52x2azVd2DmBFMfV65JaEDVVtSdoTiRixhqMLUi3VLXymhAzwyv9JtDbDSfe)

## Verify one piece offline

Use Node.js 24 or later. No package installation, RPC endpoint or wallet is required.

```sh
node verify.mjs
```

The included sample is piece 17. Its 105 transactions contain 104,260 bytes of model weights. The expected piece digest is

```text
d1ab02bedcc156d8f26bfbf246312c9d7e02ff38d00b35ba2d2d076cca61d013
```

![V1 packet counts by piece. Pieces 1–61 carry weights, 62–64 carry the corpus and code, and 65 carries the manifest. Piece 17 has 105 packets.](docs/figure.svg)

## Rebuild the complete model

![Reconstruction from 6,630 signed transactions to 6.36 MB of FP16 weights](docs/pipeline.svg)

The following command downloads the 65 wire bundles from solama.tech. It verifies the manifest first, authenticates 6,630 signed messages and writes the weights only after all checks pass. It refuses to overwrite an existing file.

```sh
node verify.mjs --mirror --out solama.f16
```

For a local archive, supply a directory containing `1.bin` through `65.bin`. Omit `--out` to verify without writing weights.

```sh
node verify.mjs --dir ./packets
```

The expected file is 6,359,808 bytes. The SHA-256 of the complete weight file is

```text
8da55c99fc19079dfe0ae353384e93682b85e5c589337b151d2cae6239c57bd0
```

## What a successful run establishes

Each transaction matches the pinned signature index and passes Ed25519 verification. Each piece matches a digest in the pinned manifest. The verifier never executes downloaded code.

A valid signature alone cannot establish inclusion or finality. For an independent chain check, query an archival mainnet provider with [getTransaction](https://solana.com/docs/rpc/http/gettransaction), request finalized commitment and base64 encoding, confirm a successful execution and compare the returned transaction bytes. The index uses one array per piece, in packet order.

## Tests

```sh
node --test
```

The tests cover tampered bytes, truncated and reordered packets, a substituted signer, incorrect manifests and incomplete assemblies. See [SECURITY.md](SECURITY.md) for the trust assumptions.


## Check the mainnet sample

Run `node mainnet.mjs` to compare piece 17 packets 0 and 104 with finalized transactions. The command uses the public Solana mainnet endpoint and makes at most three read-only requests, including a genesis check. There are no retries or private RPC settings.

[GitHub Actions results](https://github.com/solama-inference/archive-verifier/actions/workflows/mainnet.yml) show the check time, slot and transaction links in each successful run summary. The workflow runs on pushes to main and by manual request. A public endpoint may be unavailable or rate-limited. A successful sample covers only the two named transactions.

## License

The [MIT license](LICENSE) applies to the original verification code. It does not grant rights to model weights, transaction fixtures, third-party materials or SOLAMA branding.
