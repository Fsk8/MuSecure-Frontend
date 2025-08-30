// src/utils/format.ts
export const short = (s = "", head = 10, tail = 6) =>
  s && s.length > head + tail + 3 ? `${s.slice(0, head)}…${s.slice(-tail)}` : s;

export const is0x32 = (s = "") => /^0x[0-9a-fA-F]{64}$/.test(s);
export const isAddr = (s = "") => /^0x[0-9a-fA-F]{40}$/.test(s);

export const liskTxUrl = (tx: string) =>
  `https://sepolia-blockscout.lisk.com/tx/${tx}`;

export const fvmTxUrl = (tx: string) =>
  `https://calibration.filscan.io/tipset/txs/${tx}`;

export const cleanCid = (v = "") =>
  v.trim().toLowerCase().startsWith("ipfs://") ? v.trim().slice(7) : v.trim();

export const gatewayPreview = (cid: string, encrypted: boolean) => {
  const raw = cleanCid(cid);
  if (!raw) return "";
  return encrypted
    ? `https://gateway.lighthouse.storage/ipfs/${raw}`
    : `https://ipfs.io/ipfs/${raw}`;
};
