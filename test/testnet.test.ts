// End-to-end against the public testnet deployment. Skipped unless TESTNET=1
// (`npm run test:testnet`). Creates and friendbot-funds throwaway accounts.
import { Keypair } from "@stellar/stellar-sdk";
import { basicNodeSigner } from "@stellar/stellar-sdk/contract";
import { describe, expect, it } from "vitest";

import {
  CareContractError,
  careReader,
  createCareClient,
  generateKeypair,
  MemoryRecordStore,
  parseAmount,
  prepareRecord,
  read,
  readRecord,
  RecordKind,
  Role,
  submit,
  submitTx,
  syncShares,
  TESTNET,
} from "../src/index.js";

const run = process.env.TESTNET === "1";

async function fundedAccount() {
  const kp = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot failed: ${res.status}`);
  const signer = basicNodeSigner(kp, TESTNET.networkPassphrase);
  const care = createCareClient({ publicKey: kp.publicKey(), ...signer });
  return { address: kp.publicKey(), care, enc: generateKeypair() };
}

describe.runIf(run)("testnet", () => {
  it(
    "encrypted record, sharing, booking and typed errors",
    async () => {
      const [patient, doctor] = await Promise.all([fundedAccount(), fundedAccount()]);
      const reader = careReader(patient.care);
      const store = new MemoryRecordStore();

      // both publish encryption keys
      await submit(patient.care.set_encryption_key({ account: patient.address, public_key: patient.enc.publicKey }));
      await submit(doctor.care.set_encryption_key({ account: doctor.address, public_key: doctor.enc.publicKey }));
      expect(await reader.getEncryptionKey(patient.address)).toEqual(patient.enc.publicKey);

      // patient uploads an encrypted record
      const { id, hash } = await prepareRecord({
        reader,
        store,
        prefix: "upload",
        body: { title: "Vaccination card" },
        readers: [patient.address],
      });
      await submit(
        patient.care.add_record({
          caller: patient.address,
          record_id: id,
          patient: patient.address,
          kind: RecordKind.PatientUpload,
          content_hash: hash,
          consultation_id: null,
        }),
      );
      const mine = await readRecord({ reader, store, id, account: patient.address, keypair: patient.enc });
      expect(mine.body).toEqual({ title: "Vaccination card" });
      expect(mine.verified).toBe(true);

      // doctor registers (auto-verified on this deployment)
      await submit(
        doctor.care.register_provider({
          provider: doctor.address,
          role: Role.Physician,
          name: "SDK Test GP",
          specialty: "General",
          license_id: "TEST",
          fee_token: TESTNET.tokens.XLM.contractId,
          fee: parseAmount("1"),
        }),
      );
      expect((await read(doctor.care.get_provider({ account: doctor.address })))?.verified).toBe(true);

      // patient shares the record; syncShares wraps the key for the doctor
      await submit(patient.care.grant_access({ patient: patient.address, record_id: id, account: doctor.address }));
      expect(await syncShares({ reader, store, account: patient.address, keypair: patient.enc })).toBe(1);
      const theirs = await readRecord({ reader, store, id, account: doctor.address, keypair: doctor.enc });
      expect(theirs.body).toEqual({ title: "Vaccination card" });

      // booking escrows the fee; a second booking of the same slot is a typed error
      const slot = BigInt(Math.floor(Date.now() / 1000) + 3600);
      const { result: visit, hash: txHash } = await submitTx(
        patient.care.book_consultation({ patient: patient.address, provider: doctor.address, slot_start: slot, referral_id: null }),
      );
      expect(typeof visit).toBe("bigint");
      expect(txHash).toMatch(/^[0-9a-f]{64}$/);
      const again = submit(
        patient.care.book_consultation({ patient: patient.address, provider: doctor.address, slot_start: slot, referral_id: null }),
      );
      await expect(again).rejects.toBeInstanceOf(CareContractError);
      await expect(again).rejects.toMatchObject({ errorName: "SlotTaken" });

      // cancel before the slot: full refund
      await submit(patient.care.cancel_consultation({ caller: patient.address, consultation_id: visit }));
      expect((await read(patient.care.get_consultation({ id: visit })))?.status).toBe(2);
    },
    180_000,
  );
});
