// src/components/AnchorCalibration.tsx
import { useEffect, useMemo, useState } from "react";
import {
  useAccount,
  useSwitchChain,
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { filecoinCalibration } from "../lib/wagmi";
import anchor from "../abi/MuSecureAnchor.json";
import Copy from "./Copy";
import { fvmTxUrl, short } from "../utils/format";

type Props = {
  presetCid?: string;
  presetHash?: string;
};

export default function AnchorCalibration({ presetCid, presetHash }: Props) {
  const { address, isConnected, chain } = useAccount();
  const { switchChain } = useSwitchChain();
  const { data: txHash, isPending, writeContract } = useWriteContract();
  const {
    isLoading: isConfirming,
    isSuccess: ok,
    data: receipt,
  } = useWaitForTransactionReceipt({ hash: txHash });

  const [workId, setWorkId] = useState<number>(0);
  const [owner, setOwner] = useState<string>("");
  const [cidRoot, setCidRoot] = useState<string>(presetCid || "");
  const [hashFingerprint, setHashFingerprint] = useState<string>(
    presetHash || ""
  );
  const [liskBlock, setLiskBlock] = useState<number>(0);
  const [liskTx, setLiskTx] = useState<string>("");

  const [demo, setDemo] = useState(false);

  useEffect(() => {
    if (presetCid) setCidRoot(presetCid);
  }, [presetCid]);
  useEffect(() => {
    if (presetHash) setHashFingerprint(presetHash);
  }, [presetHash]);

  const A: any = anchor || {};
  const hasAnchor = Boolean(
    A.address && Array.isArray(A.abi) && A.abi.length > 0
  );

  const onSwitch = () => switchChain({ chainId: filecoinCalibration.id });

  const isAddrOk = /^0x[0-9a-fA-F]{40}$/.test((owner || address || "").trim());
  const isHashOk = /^0x[0-9a-fA-F]{64}$/.test(hashFingerprint.trim());
  const hasCid = (cidRoot || "").trim().length > 0;
  const isLiskTxOk = /^0x[0-9a-fA-F]{64}$/.test(liskTx.trim());

  const canAnchor = useMemo(() => {
    if (demo) return isHashOk && hasCid && isLiskTxOk && liskBlock >= 0;
    return (
      isConnected &&
      hasAnchor &&
      isAddrOk &&
      isHashOk &&
      hasCid &&
      isLiskTxOk &&
      liskBlock >= 0
    );
  }, [
    demo,
    isConnected,
    hasAnchor,
    isAddrOk,
    isHashOk,
    hasCid,
    isLiskTxOk,
    liskBlock,
  ]);

  function downloadAnchorPack() {
    const pack = {
      schema: "musecure.anchor-demo.v1",
      workId,
      owner: owner || address,
      cidRoot,
      hashFingerprint,
      liskBlock,
      liskTx,
      createdAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `anchor-demo-${workId || "w"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const doAnchor = () => {
    if (demo || !hasAnchor) {
      downloadAnchorPack();
      return;
    }
    return writeContract({
      address: A.address,
      abi: A.abi,
      functionName: "anchorSingle",
      args: [
        BigInt(workId),
        (owner || address) as `0x${string}`,
        cidRoot,
        hashFingerprint as `0x${string}`,
        BigInt(liskBlock),
        liskTx,
      ],
    });
  };

  return (
    <div className="card mt-4">
      <div className="card-body">
        <h5 className="card-title">Anclar en Filecoin (Calibration)</h5>

        {!hasAnchor && !demo && (
          <div className="alert alert-warning">
            <strong>Atención:</strong> ABI/address de MuSecureAnchor no
            configurados en <code>src/abi/MuSecureAnchor.ts</code>. Puedes
            activar <em>Demo mode</em> para generar el JSON sin on-chain.
          </div>
        )}

        {chain?.id !== filecoinCalibration.id && (
          <button className="btn btn-warning mb-3" onClick={onSwitch}>
            Cambiar a Filecoin Calibration
          </button>
        )}

        <div className="form-check form-switch mb-3">
          <input
            className="form-check-input"
            type="checkbox"
            id="demo"
            checked={demo}
            onChange={(e) => setDemo(e.target.checked)}
          />
          <label className="form-check-label" htmlFor="demo">
            Demo mode (sin on-chain)
          </label>
        </div>

        <div className="row g-3">
          <div className="col-md-2">
            <label className="form-label">workId</label>
            <input
              type="number"
              className="form-control"
              value={workId}
              onChange={(e) => setWorkId(Number(e.target.value))}
            />
          </div>
          <div className="col-md-4">
            <label className="form-label">owner (opcional)</label>
            <input
              className="form-control"
              placeholder={address || "0x..."}
              value={owner}
              onChange={(e) => setOwner(e.target.value)}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label">CID raíz</label>
            <input
              className="form-control"
              value={cidRoot}
              onChange={(e) => setCidRoot(e.target.value)}
            />
          </div>
          <div className="col-md-6">
            <label className="form-label">hashFingerprint (0x… 32 bytes)</label>
            <input
              className="form-control"
              value={hashFingerprint}
              onChange={(e) => setHashFingerprint(e.target.value)}
            />
          </div>
          <div className="col-md-3">
            <label className="form-label">Lisk block</label>
            <input
              type="number"
              className="form-control"
              value={liskBlock}
              onChange={(e) => setLiskBlock(Number(e.target.value))}
            />
          </div>
          <div className="col-md-9">
            <label className="form-label">Lisk tx hash (0x…)</label>
            <input
              className="form-control"
              value={liskTx}
              onChange={(e) => setLiskTx(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-3 d-flex align-items-center gap-3">
          <button
            className="btn btn-success"
            onClick={doAnchor}
            disabled={!canAnchor || isPending || isConfirming}
          >
            {isPending
              ? "Firmando…"
              : isConfirming
              ? "Confirmando…"
              : demo
              ? "Generar Anchor Pack"
              : "Anclar evento"}
          </button>

          {!demo && ok && receipt?.transactionHash && (
            <div className="d-flex align-items-center gap-2">
              <span className="badge text-bg-success">
                Tx: {short(receipt.transactionHash)}
              </span>
              <Copy text={receipt.transactionHash} label="Copiar Tx" />
              <a
                className="btn btn-sm btn-link"
                href={fvmTxUrl(receipt.transactionHash)}
                target="_blank"
                rel="noreferrer"
              >
                Ver en explorer
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
