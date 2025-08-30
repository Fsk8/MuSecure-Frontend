// src/lib/lisk.ts
import { defineChain } from "viem";

export const liskSepolia = defineChain({
  id: 4202, // Lisk Sepolia (ajústalo si es mainnet)
  name: "Lisk Sepolia",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: {
      http: [
        process.env.NEXT_PUBLIC_LISK_RPC! /* p.ej. https://<tu-rpc-lisk> */,
      ],
    },
    public: { http: [process.env.NEXT_PUBLIC_LISK_RPC!] },
  },
  blockExplorers: {
    default: { name: "Blockscout", url: "https://<tu-explorer-lisk>" },
  }, // opcional
});
