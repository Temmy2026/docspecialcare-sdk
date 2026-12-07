import { Networks } from "@stellar/stellar-sdk";

export interface TokenInfo {
  symbol: string;
  /** Stellar Asset Contract id (C...). */
  contractId: string;
  decimals: number;
}

export interface NetworkConfig {
  name: string;
  rpcUrl: string;
  networkPassphrase: string;
  /** Deployed DocSpecialCare contract (C...). */
  contractId: string;
  tokens: { XLM: TokenInfo; USDC?: TokenInfo };
  explorerUrl?: string;
}

/**
 * Public testnet deployment. Testnet is reset from time to time; if this
 * contract id stops working, deploy your own (see docspecialcare-contracts)
 * and pass a custom `NetworkConfig`.
 *
 * This deployment verifies providers as soon as they register, so anyone can
 * try every role. Never treat its data as real.
 */
export const TESTNET: NetworkConfig = {
  name: "testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: Networks.TESTNET,
  contractId: "CDYT3P5MA5RR3Y32YKO7BV2BMDUWLED7HCHLVFZKCVJ3V2FEY554H5HH",
  tokens: {
    XLM: { symbol: "XLM", contractId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC", decimals: 7 },
    // Circle's testnet USDC (issuer GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5)
    USDC: { symbol: "USDC", contractId: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA", decimals: 7 },
  },
  explorerUrl: "https://stellar.expert/explorer/testnet",
};

/** Finds the token config for a token contract id, e.g. to format a fee. */
export function tokenById(network: NetworkConfig, contractId: string): TokenInfo | undefined {
  return Object.values(network.tokens).find((t) => t?.contractId === contractId);
}
