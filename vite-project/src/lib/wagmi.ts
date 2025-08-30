import { createConfig, http } from "wagmi";
import { defineChain } from "viem";
import { injected } from "wagmi/connectors";
import { QueryClient } from "@tanstack/react-query";

export const liskSepolia = defineChain({
  id: 4202,
  name: "Lisk Sepolia",
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: {
    default: {
      http: [
        import.meta.env.VITE_LISK_RPC || "https://rpc.sepolia-api.lisk.com",
      ],
    },
    public: {
      http: [
        import.meta.env.VITE_LISK_RPC || "https://rpc.sepolia-api.lisk.com",
      ],
    },
  },
  blockExplorers: {
    default: { name: "Blockscout", url: "https://sepolia-blockscout.lisk.com" },
  },
});

export const filecoinCalibration = defineChain({
  id: 314159,
  name: "Filecoin Calibration",
  nativeCurrency: { name: "test FIL", symbol: "tFIL", decimals: 18 },
  rpcUrls: {
    default: {
      http: [
        import.meta.env.VITE_FVM_RPC ||
          "https://api.calibration.node.glif.io/rpc/v1",
      ],
    },
    public: {
      http: [
        import.meta.env.VITE_FVM_RPC ||
          "https://api.calibration.node.glif.io/rpc/v1",
      ],
    },
  },
  blockExplorers: {
    // usa el que prefieras; puedes cambiar la URL al explorer que estés usando
    default: { name: "Filscan", url: "https://calibration.filscan.io" },
  },
});

export const queryClient = new QueryClient();

export const config = createConfig({
  chains: [liskSepolia, filecoinCalibration],
  connectors: [injected({ shimDisconnect: true })],
  transports: {
    [liskSepolia.id]: http(liskSepolia.rpcUrls.default.http[0]),
    [filecoinCalibration.id]: http(filecoinCalibration.rpcUrls.default.http[0]),
  },
});
