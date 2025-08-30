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

import { createPublicClient, http } from "viem";

type Props = {
  presetCid?: string;
  presetHash?: string;
};

const LISK_SEPOLIA_RPC = "https://rpc.sepolia-api.lisk.com"; // RPC público Lisk Sepolia
const FVM_CALIBRATION_RPC = "https://api.calibration.node.glif.io/rpc/v1"; // RPC público Filecoin Calibration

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

  // NUEVO: fuente Lisk (URL o hash) para autocompletar hash y bloque
  const [liskSource, setLiskSource] = useState<string>("");

  const [liskBlock, setLiskBlock] = useState<number>(0);
  const [liskTx, setLiskTx] = useState<string>("");

  const [demo, setDemo] = useState(false);

  // feedback y diagnósticos
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [whyDisabled, setWhyDisabled] = useState<string[]>([]);
  const [isOwner, setIsOwner] = useState<boolean | null>(null);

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
  const isHashOk = /^0x[0-9a-fA-F]{64}$/.test((hashFingerprint || "").trim());
  const hasCid = (cidRoot || "").trim().length > 0;
  const isLiskTxOk = /^0x[0-9a-fA-F]{64}$/.test((liskTx || "").trim());

  // Clientes públicos (solo lectura)
  const liskClient = useMemo(
    () => createPublicClient({ transport: http(LISK_SEPOLIA_RPC) }),
    []
  );
  const fvmClient = useMemo(
    () => createPublicClient({ transport: http(FVM_CALIBRATION_RPC) }),
    []
  );

  // Extrae hash si pegan un URL de Blockscout u otro: busca cualquier 0x...64
  useEffect(() => {
    const s = (liskSource || "").trim();
    if (!s) return;
    const m = s.match(/0x[0-9a-fA-F]{64}/);
    if (m?.[0]) setLiskTx(m[0]);
  }, [liskSource]);

  // Con hash válido, trae blockNumber de Lisk
  useEffect(() => {
    (async () => {
      const h = liskTx.trim();
      if (!/^0x[0-9a-fA-F]{64}$/.test(h)) return;
      try {
        const r = await liskClient.getTransactionReceipt({
          hash: h as `0x${string}`,
        });
        if (r?.blockNumber !== undefined) setLiskBlock(Number(r.blockNumber));
      } catch (err) {
        // No rompas la UI si falla el RPC
        console.warn("No se pudo obtener el bloque de Lisk:", err);
      }
    })();
  }, [liskTx, liskClient]);

  // Chequea que la cuenta conectada sea el owner del contrato (onlyOwner)
  useEffect(() => {
    (async () => {
      try {
        if (!A?.abi || !A?.address || !address) {
          setIsOwner(null);
          return;
        }
        const ownerOnChain = await fvmClient.readContract({
          address: A.address as `0x${string}`,
          abi: A.abi,
          functionName: "owner",
          args: [],
        });
        setIsOwner(
          String(ownerOnChain).toLowerCase() === String(address).toLowerCase()
        );
      } catch {
        setIsOwner(null);
      }
    })();
  }, [A?.abi, A?.address, address, fvmClient]);

  // Razones de disabled (para depurar UX)
  useEffect(() => {
    const rs: string[] = [];
    if (!demo) {
      if (!isConnected) rs.push("Conecta tu wallet");
      if (chain?.id !== filecoinCalibration.id)
        rs.push("Cámbiate a Filecoin Calibration");
      if (!hasAnchor) rs.push("Configura ABI/address de MuSecureAnchor");
      if (!isAddrOk) rs.push("Owner inválido (o usa tu address conectado)");
      if (isOwner === false) rs.push("No eres el owner del contrato");
    }
    if (!hasCid) rs.push("CID raíz es obligatorio");
    // si fingerprint vacío, usaremos 0x00..00; no bloqueamos por esto
    if (!(liskBlock > 0)) rs.push("Lisk block debe ser > 0");
    if (!isLiskTxOk) rs.push("Lisk tx hash debe ser 0x + 64 hex");
    setWhyDisabled(rs);
  }, [
    demo,
    isConnected,
    chain?.id,
    hasAnchor,
    isAddrOk,
    isOwner,
    hasCid,
    liskBlock,
    isLiskTxOk,
  ]);

  function downloadAnchorPack() {
    const pack = {
      schema: "musecure.anchor-demo.v1",
      workId,
      owner: owner || address,
      cidRoot,
      hashFingerprint: hashFingerprint || "0x" + "0".repeat(64),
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

  const doAnchor = async () => {
    setErrorMsg("");
    if (demo || !hasAnchor) {
      downloadAnchorPack();
      return;
    }
    try {
      const safeFingerprint = (
        hashFingerprint?.trim() ? hashFingerprint.trim() : "0x" + "0".repeat(64)
      ) as `0x${string}`;

      await writeContract({
        address: A.address as `0x${string}`,
        abi: A.abi,
        functionName: "anchorSingle",
        args: [
          BigInt(workId || 0), // si tu contrato requiere > 0, ajusta validación arriba
          (owner || address) as `0x${string}`,
          cidRoot,
          safeFingerprint,
          BigInt(liskBlock || 0),
          liskTx as `0x${string}`,
        ],
      });
    } catch (e: any) {
      console.error(e);
      setErrorMsg(
        e?.shortMessage || e?.message || e?.cause?.message || String(e)
      );
    }
  };

  return (
    <div className="card mt-4">
      <div className="card-body">
        <h5 className="card-title">Anclar en Filecoin (Calibration)</h5>

        {!hasAnchor && !demo && (
          <div className="alert alert-warning">
            <strong>Atención:</strong> ABI/address de MuSecureAnchor no
            configurados en <code>src/abi/MuSecureAnchor.json</code>. Puedes
            activar <em>Demo mode</em>.
          </div>
        )}

        {chain?.id !== filecoinCalibration.id && (
          <button className="btn btn-warning mb-3" onClick={onSwitch}>
            Cambiar a Filecoin Calibration
          </button>
        )}

        {isOwner === false && (
          <div className="alert alert-info">
            Debes conectar la wallet del <strong>owner</strong> para anclar (
            <code>onlyOwner</code>).
          </div>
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
              placeholder="0x + 64 hex (vacío = 0x00..00)"
            />
          </div>

          {/* NUEVO: fuente Lisk (URL o hash); autocompleta hash y bloque */}
          <div className="col-md-12">
            <label className="form-label">Fuente Lisk (URL o hash)</label>
            <input
              className="form-control"
              placeholder="https://sepolia-blockscout.lisk.com/tx/0x... o 0x..."
              value={liskSource}
              onChange={(e) => setLiskSource(e.target.value)}
            />
            <div className="form-text">
              Pega el enlace o hash y completamos <strong>tx hash</strong> y{" "}
              <strong>block</strong> automáticamente.
            </div>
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
            disabled={whyDisabled.length > 0 || isPending || isConfirming}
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

        {/* Feedback de validaciones y errores */}
        {whyDisabled.length > 0 && (
          <div className="text-danger small mt-2">
            {whyDisabled.map((r, i) => (
              <div key={i}>• {r}</div>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="alert alert-danger mt-2">
            <strong>Error:</strong> {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
}
