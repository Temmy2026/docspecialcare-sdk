import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  target: "es2022",
  // keep the Stellar SDK and tweetnacl as peer installs rather than bundling them
  external: ["@stellar/stellar-sdk", "tweetnacl", "buffer"],
});
