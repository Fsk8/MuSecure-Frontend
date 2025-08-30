import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { liskSepolia } from "../lib/wagmi";

export default function Connect() {
  const { address, isConnected, chain } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();

  const onConnect = () => {
    const preferred =
      connectors.find((c) => c.id === "injected") ?? connectors[0];
    if (!preferred) {
      alert("Instala una wallet (MetaMask).");
      return;
    }
    connect({ connector: preferred });
  };

  if (!isConnected) {
    return (
      <button
        className="btn btn-primary"
        onClick={onConnect}
        disabled={isPending}
      >
        {isPending ? "Conectando…" : "Conectar Wallet"}
      </button>
    );
  }

  if (chain?.id !== liskSepolia.id) {
    return (
      <div className="d-flex gap-2 align-items-center">
        <span>Red actual: {chain?.name ?? "—"}</span>
        <button
          className="btn btn-warning"
          onClick={() => switchChain({ chainId: liskSepolia.id })}
        >
          Cambiar a Lisk Sepolia
        </button>
        <button
          className="btn btn-outline-secondary"
          onClick={() => disconnect()}
        >
          Desconectar
        </button>
      </div>
    );
  }

  return (
    <div className="d-flex gap-2 align-items-center">
      <span className="badge text-bg-success">
        Conectado: {address?.slice(0, 6)}…{address?.slice(-4)}
      </span>
      <button
        className="btn btn-outline-secondary"
        onClick={() => disconnect()}
      >
        Desconectar
      </button>
    </div>
  );
}
