import { describe, expect, it } from "vitest";

import {
  CareContractError,
  CareError,
  careErrorText,
  explainError,
  formatAmount,
  fromUnixSeconds,
  parseAmount,
  TESTNET,
  tokenById,
  toCareError,
  toUnixSeconds,
} from "../src/index.js";

describe("amounts", () => {
  it("parses decimal strings exactly", () => {
    expect(parseAmount("1")).toBe(10_000_000n);
    expect(parseAmount("1.5")).toBe(15_000_000n);
    expect(parseAmount("0.0000001")).toBe(1n);
    expect(parseAmount(" 12.30 ")).toBe(123_000_000n);
    expect(parseAmount("5", 2)).toBe(500n);
  });

  it("rejects bad input", () => {
    for (const bad of ["", "-1", "1e3", "abc", "1.2.3", "0.00000001"]) {
      expect(() => parseAmount(bad)).toThrow();
    }
  });

  it("formats without float error", () => {
    expect(formatAmount(15_000_000n)).toBe("1.5");
    expect(formatAmount(1n)).toBe("0.0000001");
    expect(formatAmount(10_000_000n)).toBe("1");
    expect(formatAmount(10_000_000n, 7, { minFraction: 2 })).toBe("1.00");
    expect(formatAmount(-25_000_000n)).toBe("-2.5");
    expect(formatAmount(parseAmount("123456789.1234567"))).toBe("123456789.1234567");
  });

  it("converts slot times", () => {
    const d = new Date("2026-12-07T10:00:00Z");
    expect(toUnixSeconds(d)).toBe(1796637600n);
    expect(fromUnixSeconds(1796637600n).toISOString()).toBe(d.toISOString());
  });
});

describe("errors", () => {
  it("has friendly text for every contract error", () => {
    for (const { message } of Object.values(CareError)) {
      expect(careErrorText[message], message).toBeTruthy();
    }
  });

  it("maps codes and names both ways", () => {
    const e = CareContractError.fromCode(8)!;
    expect(e.errorName).toBe("SlotTaken");
    expect(CareContractError.fromName("SlotTaken")!.code).toBe(8);
    expect(CareContractError.fromCode(999)).toBeUndefined();
  });

  it("recognises contract errors in simulation messages", () => {
    const e = toCareError(new Error("HostError: Error(Contract, #21)\n..."));
    expect(e?.errorName).toBe("AlreadyDispensed");
    expect(explainError(new Error("Error(Contract, #8)"))).toBe(careErrorText.SlotTaken);
    expect(explainError(new Error("User declined access"))).toMatch(/cancelled in your wallet/);
    expect(explainError(new Error("boom"))).toBe("boom");
  });
});

describe("network", () => {
  it("knows the testnet tokens", () => {
    expect(tokenById(TESTNET, TESTNET.tokens.XLM.contractId)?.symbol).toBe("XLM");
    expect(tokenById(TESTNET, TESTNET.tokens.USDC!.contractId)?.symbol).toBe("USDC");
    expect(tokenById(TESTNET, "CNOPE")).toBeUndefined();
  });
});
