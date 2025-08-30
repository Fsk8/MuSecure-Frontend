// src/components/MuSecureReg.tsx
import { useState, useMemo, useEffect, useRef } from "react";
import {
  useAccount,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
  useSignMessage,
} from "wagmi";
import { keccak256 } from "viem";
import type { SignableMessage } from "viem";
import lighthouse from "@lighthouse-web3/sdk";
import msrJson from "../abi/MuSecureRegistry.json";
import Copy from "./Copy";
import { gatewayPreview, cleanCid } from "../utils/format";

type MuSecureProps = {
  onCid?: (v: string) => void;
  onHash?: (v: string) => void;
};
type MSRShape = { address?: string; abi?: any[] };
const MSR: MSRShape = (msrJson as MSRShape) ?? {};

const ENV_ADDR = import.meta.env.VITE_MUSECURE_ADDRESS as string | undefined;
const CONTRACT_ADDRESS =
  ENV_ADDR && ENV_ADDR !== "0x0000000000000000000000000000000000000000"
    ? (ENV_ADDR as `0x${string}`)
    : (MSR?.address as `0x${string}` | undefined);
const ABI = Array.isArray(MSR?.abi) ? (MSR.abi as any[]) : [];

type PodsiDeal = {
  dealId?: string | number;
  storageProvider?: string;
  pieceCid?: string;
  network?: string;
  status?: string;
};

export default function MuSecureReg({ onCid, onHash }: MuSecureProps) {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const HAS_CONTRACT = Boolean(CONTRACT_ADDRESS && ABI && ABI.length > 0);

  const [cid, setCid] = useState("");
  const [hash, setHash] = useState("");
  const [fileInfo, setFileInfo] = useState<{
    name: string;
    size: number;
  } | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [podsi, setPodsi] = useState<{ deals: PodsiDeal[]; raw?: any } | null>(
    null
  );
  const [encrypted, setEncrypted] = useState(false);

  const [isDec, setIsDec] = useState(false);
  const [decUrl, setDecUrl] = useState<string>(""); // blob preview
  const [decErr, setDecErr] = useState<string>("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: nextId, refetch } = useReadContract({
    address: (CONTRACT_ADDRESS ||
      "0x0000000000000000000000000000000000000000") as `0x${string}`,
    abi: ABI,
    functionName: "nextId",
    query: { enabled: HAS_CONTRACT },
  });

  const { data: txHash, isPending, writeContract } = useWriteContract();
  const {
    isLoading: isConfirming,
    isSuccess: isConfirmed,
    data: receipt,
  } = useWaitForTransactionReceipt({ hash: txHash });

  useEffect(() => {
    if (isConfirmed) refetch?.();
  }, [isConfirmed, refetch]);
  useEffect(
    () => () => {
      if (decUrl) URL.revokeObjectURL(decUrl);
    },
    [decUrl]
  );

  // precarga desde localStorage
  useEffect(() => {
    const c = localStorage.getItem("musecure_cid");
    const h = localStorage.getItem("musecure_hash");
    if (c) {
      setCid(c);
      onCid?.(c);
    }
    if (h) {
      setHash(h);
      onHash?.(h);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (cid) localStorage.setItem("musecure_cid", cid);
  }, [cid]);
  useEffect(() => {
    if (hash) localStorage.setItem("musecure_hash", hash);
  }, [hash]);

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setPodsi(null);
    setDecUrl("");
    setDecErr("");
    setFileInfo({ name: f.name, size: f.size });
    const buf = await f.arrayBuffer();
    const hex = keccak256(new Uint8Array(buf));
    setHash(hex);
    onHash?.(hex);
  }

  async function onUploadWithLighthouse() {
    const apiKey = import.meta.env.VITE_LIGHTHOUSE_KEY as string;
    if (!apiKey)
      return alert("Falta VITE_LIGHTHOUSE_KEY en tu .env del frontend");

    const files = fileInputRef.current?.files;
    if (!files || files.length === 0)
      return alert("Selecciona un archivo primero.");
    const fileArr = Array.from(files);

    setProgress(0);
    setPodsi(null);
    setDecUrl("");
    setDecErr("");

    const progressCb = (data: any) => {
      const total = Number(data?.total ?? 0);
      const uploaded = Number(data?.uploaded ?? 0);
      const pct =
        total > 0
          ? Math.round((uploaded / total) * 100)
          : Math.round(Number(data?.percentage ?? data?.progress ?? 0));
      setProgress(Math.max(0, Math.min(100, pct)));
    };

    // preflight correcto
    try {
      const r = await fetch(
        "https://api.lighthouse.storage/api/user/files_uploaded?lastKey=null",
        {
          headers: { Authorization: `Bearer ${apiKey}` },
        }
      );
      if (!r.ok) {
        const t = await r.text().catch(() => "");
        throw new Error(`Preflight files_uploaded ${r.status}. ${t}`);
      }
    } catch (e: any) {
      console.error("Preflight Lighthouse fail:", e);
      alert(
        "No se pudo contactar Lighthouse. Revisa API key / CORS / red.\n" +
          (e?.message || e)
      );
      return;
    }

    const pickHash = (out: any): string | undefined => {
      if (out?.data?.Hash) return out.data.Hash; // público
      if (Array.isArray(out?.data)) return out.data[0]?.Hash; // cifrado
      return undefined;
    };

    try {
      let out: any;
      if (encrypted) {
        if (!isConnected || !address)
          return alert("Conecta tu wallet para subir cifrado.");
        const auth = await lighthouse.getAuthMessage(address as string);
        const msg = (auth?.data?.message ??
          `Authenticate – ${new Date().toISOString()}`) as SignableMessage;
        const signature = await signMessageAsync({ message: msg });

        out = await (lighthouse as any).uploadEncrypted(
          fileArr as any,
          apiKey,
          address as string,
          signature,
          progressCb as any
        );
      } else {
        out = await lighthouse.upload(
          fileArr as any,
          apiKey,
          undefined,
          progressCb as any
        );
      }

      const ipfsHash = pickHash(out);
      if (!ipfsHash) throw new Error("No se recibió CID de Lighthouse");

      const ipfsUri = `ipfs://${ipfsHash}`;
      setCid(ipfsUri);
      onCid?.(ipfsUri);
    } catch (e: any) {
      const msg =
        e?.response?.data?.message ||
        e?.data?.message ||
        e?.message ||
        (typeof e === "string" ? e : JSON.stringify(e));
      if (/Failed to fetch/i.test(msg)) {
        console.warn(
          "Posible CORS/bloqueo de red. Prueba incógnito / sin extensiones / otra red."
        );
      }
      if (/401|403/.test(msg)) {
        console.warn("Clave inválida/expirada o no autorizada.");
      }
      console.error("Lighthouse upload failed:", e);
      alert("Error subiendo a Lighthouse/IPFS: " + msg);
    }
  }

  async function onCheckPoDSI() {
    const raw = cleanCid(cid);
    if (!raw) return alert("No hay CID válido aún.");
    try {
      const url = `https://api.lighthouse.storage/api/lighthouse/get_proof?cid=${raw}&network=testnet`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const deals: PodsiDeal[] = (json?.dealInfo || json?.deals || []).map(
        (d: any) => ({
          dealId: d?.dealId ?? d?.deal_id ?? d?.id,
          storageProvider: d?.storageProvider ?? d?.miner ?? d?.provider,
          pieceCid: d?.pieceCid ?? d?.piece_cid,
          network: d?.network,
          status: d?.status,
        })
      );
      setPodsi({ deals, raw: json });
    } catch (e: any) {
      console.error(e);
      alert("Error consultando PoDSI (Calibration): " + (e?.message || e));
    }
  }

  async function onDecryptAndPreview() {
    const rawCid = cleanCid(cid);
    if (!encrypted)
      return alert("El archivo es público; no requiere descifrado.");
    if (!rawCid) return alert("No hay CID para descifrar.");
    if (!address) return alert("Conecta tu wallet (owner) para descifrar.");

    setIsDec(true);
    setDecErr("");
    setDecUrl("");
    try {
      const auth = await lighthouse.getAuthMessage(address as string);
      const msg = (auth?.data?.message ??
        `Authenticate – ${new Date().toISOString()}`) as SignableMessage;
      const signature = await signMessageAsync({ message: msg });

      const keyResp: any = await (lighthouse as any).fetchEncryptionKey(
        rawCid,
        address,
        signature
      );
      const key = keyResp?.data?.key;
      if (!key) throw new Error("No se obtuvo clave de descifrado");

      const blob: Blob = await (lighthouse as any).decryptFile(rawCid, key);
      const url = URL.createObjectURL(blob);
      setDecUrl(url);
    } catch (e: any) {
      console.error(e);
      setDecErr(e?.message || String(e));
    } finally {
      setIsDec(false);
    }
  }

  function downloadProofPack() {
    if (!cid || !hash) return;
    const pack = {
      schema: "musecure.proof.v1",
      cid,
      hash,
      file: fileInfo ? { name: fileInfo.name, size: fileInfo.size } : undefined,
      createdAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `musecure-proof-${cleanCid(cid)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const canWrite = useMemo(
    () =>
      isConnected &&
      HAS_CONTRACT &&
      cid.trim().length > 0 &&
      hash.startsWith("0x") &&
      hash.length === 66,
    [isConnected, HAS_CONTRACT, cid, hash]
  );

  const onRegister = () => {
    if (!HAS_CONTRACT) {
      alert(
        "Contrato/ABI no configurado. Revisa src/abi/MuSecureRegistry.json o VITE_MUSECURE_ADDRESS."
      );
      return;
    }
    return writeContract({
      address: CONTRACT_ADDRESS as `0x${string}`,
      abi: ABI,
      functionName: "registerWork",
      args: [cid, hash],
    });
  };

  const gatewayHref = gatewayPreview(cid, encrypted);
  const looksAudio =
    fileInfo?.name?.toLowerCase().match(/\.(mp3|wav|m4a|ogg|flac)$/) != null;

  return (
    <div className="card">
      <div className="card-body">
        <h5 className="card-title mb-3">MuSecure – Registro</h5>

        {!HAS_CONTRACT && (
          <div className="alert alert-warning">
            <strong>Atención:</strong> ABI/address del contrato no configurados.
            Las lecturas/escrituras on-chain están deshabilitadas.
          </div>
        )}

        <div className="form-check form-switch mb-3">
          <input
            className="form-check-input"
            type="checkbox"
            id="encSwitch"
            checked={encrypted}
            onChange={(e) => {
              setEncrypted(e.target.checked);
              setDecUrl("");
              setDecErr("");
            }}
          />
          <label className="form-check-label" htmlFor="encSwitch">
            Subir{" "}
            <strong>{encrypted ? "CIFRADO (owner-only)" : "PÚBLICO"}</strong>{" "}
            con Lighthouse
          </label>
        </div>

        <div className="row g-3">
          <div className="col-md-6 col-12">
            <label className="form-label">
              Archivo de la obra (audio, etc.)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              className="form-control"
              onChange={onPickFile}
              // accept="audio/*"
            />

            {/* Drag & Drop */}
            <div
              className="border rounded p-3 text-center text-muted mt-2"
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={async (e) => {
                e.preventDefault();
                e.stopPropagation();
                const f = e.dataTransfer.files?.[0];
                if (!f) return;
                if (fileInputRef.current) {
                  const dt = new DataTransfer();
                  dt.items.add(f);
                  fileInputRef.current.files = dt.files;
                }
                const buf = await f.arrayBuffer();
                const hex = keccak256(new Uint8Array(buf));
                setFileInfo({ name: f.name, size: f.size });
                setHash(hex);
                onHash?.(hex);
              }}
            >
              Arrastra y suelta un archivo aquí para calcular su hash y
              prepararlo para subir
            </div>

            {fileInfo && (
              <div className="form-text">
                Seleccionado: <strong>{fileInfo.name}</strong> (
                {(fileInfo.size / 1024 / 1024).toFixed(2)} MB)
              </div>
            )}

            <div className="d-flex flex-wrap gap-2 mt-2">
              <button
                className="btn btn-outline-primary"
                onClick={onUploadWithLighthouse}
              >
                {encrypted
                  ? "Subir cifrado (Lighthouse)"
                  : "Subir público (Lighthouse)"}
              </button>

              {progress > 0 && (
                <div
                  className="progress flex-grow-1"
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="progress-bar"
                    style={{ width: `${progress}%` }}
                  >
                    {progress}%
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Hash */}
          <div className="col-md-6 col-12">
            <label className="form-label">
              Hash (keccak256 – autogenerado)
            </label>
            <div className="input-group">
              <input
                className="form-control"
                value={hash}
                onChange={(e) => {
                  setHash(e.target.value);
                  onHash?.(e.target.value);
                }}
                placeholder="0x… (64 hex)"
              />
              <Copy
                text={hash}
                label="Copiar Hash"
                className="input-group-text btn"
              />
            </div>
            <div className="form-text">
              Debe medir 66 caracteres (0x + 64 hex).
            </div>
          </div>

          {/* CID + Preview */}
          <div className="col-12">
            <label className="form-label">CID raíz (ipfs://...)</label>
            <div className="input-group">
              <input
                className="form-control"
                value={cid}
                onChange={(e) => {
                  setCid(e.target.value);
                  onCid?.(e.target.value);
                }}
                placeholder="ipfs://bafy..."
              />
              <Copy
                text={cid}
                label="Copiar CID"
                className="input-group-text btn"
              />
            </div>
            {gatewayHref && (
              <div className="form-text">
                Preview:{" "}
                <a href={gatewayHref} target="_blank" rel="noreferrer">
                  {gatewayHref}
                </a>
                {encrypted && (
                  <>
                    {" "}
                    · <em>(Contenido cifrado, requiere decryption)</em>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Descifrado/preview */}
        {encrypted && cleanCid(cid) && (
          <div className="mt-3 d-flex flex-column gap-2">
            <button
              className="btn btn-outline-success"
              onClick={onDecryptAndPreview}
              disabled={isDec}
            >
              {isDec ? "Descifrando…" : "Descifrar y previsualizar"}
            </button>
            {decErr && (
              <div className="alert alert-danger py-2 mb-0">{decErr}</div>
            )}
            {decUrl && (
              <div className="alert alert-light border">
                {looksAudio ? (
                  <audio src={decUrl} controls style={{ width: "100%" }} />
                ) : (
                  <p className="mb-2">Archivo descifrado listo.</p>
                )}
                <a
                  className="btn btn-sm btn-secondary mt-2"
                  href={decUrl}
                  download
                >
                  Descargar archivo descifrado
                </a>
              </div>
            )}
          </div>
        )}

        <hr className="my-3" />

        {/* PoDSI */}
        <div className="d-flex gap-2 mb-2">
          <button
            className="btn btn-outline-secondary"
            onClick={onCheckPoDSI}
            disabled={!cleanCid(cid)}
          >
            Consultar PoDSI (Calibration)
          </button>
        </div>
        {podsi && (
          <div className="alert alert-secondary">
            <div className="mb-1">
              <strong>Deals encontrados:</strong> {podsi.deals.length || 0}
            </div>
            <ul className="mb-0">
              {podsi.deals.map((d, i) => (
                <li key={i}>
                  dealId: <code>{String(d.dealId ?? "—")}</code> · provider:{" "}
                  <code>{d.storageProvider ?? "—"}</code> · pieceCid:{" "}
                  <code>{d.pieceCid ?? "—"}</code> · status:{" "}
                  <code>{d.status ?? "—"}</code>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* On-chain info */}
        <p className="mb-2">
          <strong>Contrato:</strong> {HAS_CONTRACT ? CONTRACT_ADDRESS : "—"} ·{" "}
          <strong>nextId:</strong>{" "}
          {HAS_CONTRACT ? nextId?.toString?.() ?? "—" : "—"}
          {receipt?.transactionHash && (
            <>
              {" "}
              · <strong>Última tx:</strong>{" "}
              <code>
                {receipt.transactionHash.slice(0, 10)}…
                {receipt.transactionHash.slice(-6)}
              </code>
            </>
          )}
        </p>

        <div className="d-flex align-items-center">
          <button
            className="btn btn-success"
            onClick={onRegister}
            disabled={!canWrite || isPending || isConfirming}
          >
            {isPending
              ? "Firmando…"
              : isConfirming
              ? "Confirmando…"
              : "Registrar Obra"}
          </button>
          <button
            className="btn btn-outline-dark ms-2"
            onClick={downloadProofPack}
            disabled={!cid || !hash}
          >
            Descargar Proof Pack (JSON)
          </button>
        </div>
      </div>
    </div>
  );
}
