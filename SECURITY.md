# Security policy

This SDK is in early development and targets **testnet only**. It has not been audited.

## Reporting a vulnerability

Please report vulnerabilities privately through [GitHub security advisories](https://github.com/docspecialcare/docspecialcare-sdk/security/advisories/new). Do not open a public issue.

Include the affected function, the impact and steps to reproduce. A failing unit test is ideal.

We aim to acknowledge reports within 72 hours.

## In scope

- Anything that lets a party other than the intended readers decrypt a record or chat message
- Weaknesses in key derivation, key wrapping or the sealed-record format
- `readRecord` reporting `verified: true` for ciphertext that doesn't match the on-chain hash
- Secret keys, record keys or plaintext leaking into logs, storage or network requests
