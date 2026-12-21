/**
 * Stellar address validation helpers.
 *
 * Thin wrappers around `lib/stellar.ts` so consumers can import from
 * `@/lib/utils/stellar-validation` without depending on the full module.
 */

import { isValidStellarAddress as checkStellarAddress } from "@/lib/stellar";

export interface StellarAddressValidation {
  valid: boolean;
  error?: string;
}

/**
 * Validates a Stellar address and maps the low-level `reason` to the
 * `{ valid, error }` shape expected by `stellar-uri.ts` and the
 * beneficiaries schema.
 */
export function validateStellarAddress(
  address: string | null | undefined,
): StellarAddressValidation {
  if (!address) {
    return { valid: false, error: "Stellar address is required" };
  }

  const result = checkStellarAddress(address);
  if (result.valid) return { valid: true };

  return {
    valid: false,
    error: result.reason ?? "Invalid Stellar address",
  };
}

/**
 * Returns true when the given value is a valid Stellar address.
 */
export function isValidStellarAddress(
  address: string | null | undefined,
): boolean {
  return validateStellarAddress(address).valid;
}

/**
 * Returns true when a memo is required for the given destination address.
 *
 * There is no authoritative, documented list of exchange custody addresses in
 * this repository, so this conservatively returns false instead of guessing.
 * Exchanges that require memos are expected to show that requirement in the
 * payment URI / QR itself once an integration supplies the list.
 */
export function requiresMemo(
  address: string | null | undefined,
): boolean {
  if (!address) return false;
  return false;
}

/**
 * Returns true when a memo is required for the given destination address.
 */
export function addressRequiresMemo(
  address: string | null | undefined,
): boolean {
  if (!address) return false;
  return requiresMemo(address);
}
