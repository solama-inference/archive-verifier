# SOLAMA1 wire format

V1 uses legacy Solana transactions with one Ed25519 signature, the publisher as fee payer and a single SPL Noop instruction with no account arguments. The parser deliberately supports only this layout.

| Offset in instruction data | Width in bytes | Field |
| --- | ---: | --- |
| 0 | 7 | ASCII `SOLAMA1` |
| 7 | 32 | SHA-256 of the exact manifest bytes |
| 39 | 1 | Piece number, starting at 1 |
| 40 | 1 | Packet number within the piece, starting at 0 |
| 41 | 1–1,000 | Payload |

A bundle concatenates serialized transactions. Each begins with a two-byte little-endian length, excluding the length field itself. The signature index is ordered first by piece and then by packet.

## Assembly

1. Recover piece 65 and check the manifest digest against the pinned root.
2. Read the signed payloads of pieces 1 through 64 in index order. Validate each byte count, packet count and piece digest.
3. Concatenate pieces 1 through 61 for the FP16 weights. Pieces 62, 63 and 64 contain the corpus, training script and inference code respectively.
4. Compare the final weight digest with the independent constant in the verifier.

The manifest root is `9d9b84d16a6647e5c1a39807c3ab27cafd39df0b762842c81df772567c2f21d1`. Even a new trailing newline changes this digest. The signed fixtures are stored without text conversion.

