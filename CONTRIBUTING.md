# Contributing

Thanks for helping build DocSpecialCare. This repo is the TypeScript SDK. The contract and the web app live in their own repos under [github.com/docspecialcare](https://github.com/docspecialcare).

## Before you start

1. **Get assigned first.** During a [Drips Wave](https://www.drips.network/wave/stellar), apply for the issue in the Drips Wave app; the maintainers assign one applicant there. Outside a Wave, comment on the issue to ask for it. Please don't open a PR for an issue that is assigned to someone else.
2. If you want to make a change with no issue yet, open one first. Changes to the public API or the encryption format need agreement before code.
3. **One issue per PR.** Link it with `Closes #<number>` and meet every item in the issue's acceptance criteria. Ask in the issue or in [Discussions](https://github.com/docspecialcare/docspecialcare-sdk/discussions) if anything is unclear; scope can be adjusted before you start.
4. **Response times.** During a Wave we aim to answer applications, questions and reviews within 24 hours; otherwise within a few days.
5. **AI tools** are fine, but you must have run, tested and understood everything you submit and be able to explain it in review. Untested or unexplained generated code will be closed (this is also a Drips Wave rule).

## Setup

Node 22.12 or newer.

```bash
npm install
npm run typecheck && npm test
```

## Making a change

- Keep a PR to one issue.
- Add tests in `test/`. Use `MemoryRecordStore` and a fake `CareReader` (see `test/records.test.ts`) instead of the network.
- If you touch contract calls, also run `npm run test:testnet`. It only uses testnet and friendbot.
- Don't edit `src/generated/` by hand. Regenerate it with `npm run bindings` (see README).
- Export anything public from `src/index.ts` and document it in the README.

## Cryptography rules

- Only use primitives from `tweetnacl` (or another audited library agreed in an issue). No hand-rolled crypto.
- Never log, persist or send secret keys, record keys, wallet signatures used for key derivation, or plaintext record bodies.
- **Changing the sealed format** (`SealedRecord`, `WrappedKey`, key derivation) breaks every stored record. It needs a version bump and a migration plan in the issue first.
- Every test of a security property also needs a negative case: wrong key, tampered ciphertext, wrong hash.

## Code of conduct

Be respectful and constructive. Harassment of any kind is not tolerated.

## License

Your contributions are licensed under [Apache-2.0](LICENSE).
