import { CareError } from "./generated/types.js";

/** Contract error names, as defined in the contract's `CareError` enum. */
export type CareErrorName = (typeof CareError)[keyof typeof CareError]["message"];

/** Plain-language text for each contract error, for showing to users. */
export const careErrorText: Record<CareErrorName, string> = {
  InvalidInput: "Some details are missing, too long, or out of range.",
  TokenNotAllowed: "This payment token is not accepted.",
  ProviderNotFound: "That provider is not registered.",
  ProviderNotVerified: "That provider has not been verified yet.",
  WrongRole: "That provider does not offer this service.",
  SelfDealing: "You cannot book, refer or prescribe to yourself.",
  SlotInPast: "That time slot has already started.",
  SlotTaken: "That time slot is already booked.",
  ReferralRequired: "Specialists can only be booked with a referral.",
  ReferralNotFound: "That referral does not exist.",
  ReferralMismatch: "That referral is for a different patient or specialist.",
  ReferralUsed: "That referral has already been used for a booking.",
  ConsultationNotFound: "That consultation does not exist.",
  NotParticipant: "Your account is not allowed to do this.",
  InvalidStatus: "This can't be done at the current stage.",
  CancelWindowClosed: "The appointment is in progress. You can cancel after the no-show grace period.",
  TooEarly: "The appointment has not started yet.",
  LabOrderNotFound: "That lab order does not exist.",
  PrescriptionNotFound: "That prescription does not exist.",
  PrescriptionExpired: "This prescription has expired.",
  AlreadyDispensed: "This prescription has already been dispensed.",
  RecordNotFound: "That record does not exist.",
  RecordExists: "A record with this id already exists.",
  TooManyViewers: "This record is already shared with the maximum number of people.",
  CannotRevokePatient: "The patient always keeps access to their own records.",
  WrongRecordKind: "This kind of record is created through its own step in the care flow.",
};

const codeByName = new Map<string, number>(
  Object.entries(CareError).map(([code, { message }]) => [message, Number(code)]),
);

/** A typed error returned by the DocSpecialCare contract. */
export class CareContractError extends Error {
  constructor(
    readonly code: number,
    readonly errorName: CareErrorName,
  ) {
    super(careErrorText[errorName] ?? errorName);
    this.name = "CareContractError";
  }

  static fromCode(code: number): CareContractError | undefined {
    const entry = (CareError as Record<number, { message: CareErrorName }>)[code];
    return entry ? new CareContractError(code, entry.message) : undefined;
  }

  static fromName(name: string): CareContractError | undefined {
    const code = codeByName.get(name);
    return code === undefined ? undefined : new CareContractError(code, name as CareErrorName);
  }
}

const CONTRACT_ERROR = /Error\(Contract, #(\d+)\)/;

/**
 * Best-effort conversion of anything thrown while calling the contract into a
 * `CareContractError` (when it is one) so the UI can show `careErrorText`.
 */
export function toCareError(e: unknown): CareContractError | undefined {
  if (e instanceof CareContractError) return e;
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string") {
    const byName = CareContractError.fromName(e.message);
    if (byName) return byName;
    const m = e.message.match(CONTRACT_ERROR);
    if (m) return CareContractError.fromCode(Number(m[1]));
  }
  if (typeof e === "string") {
    const m = e.match(CONTRACT_ERROR);
    if (m) return CareContractError.fromCode(Number(m[1]));
  }
  return undefined;
}

/** A message to show the user for any error from a contract call. */
export function explainError(e: unknown): string {
  const care = toCareError(e);
  if (care) return care.message;
  const msg = e instanceof Error ? e.message : String(e);
  if (/reject|denied|declined|cancel/i.test(msg)) return "The request was cancelled in your wallet.";
  if (/insufficient|underfunded|balance/i.test(msg)) return "Your balance is too low for this payment and its network fee.";
  return msg;
}
