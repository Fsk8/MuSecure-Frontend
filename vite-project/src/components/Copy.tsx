// src/components/Copy.tsx
type Props = { text: string; label?: string; className?: string };
export default function Copy({ text, label, className }: Props) {
  if (!text) return null;
  return (
    <button
      type="button"
      className={`btn btn-sm btn-outline-secondary ${className || ""}`}
      onClick={() => navigator.clipboard.writeText(text)}
      title="Copiar al portapapeles"
    >
      {label ?? "Copiar"}
    </button>
  );
}
