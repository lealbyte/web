import { BrandIcon } from "@/components/ui/BrandIcon";

/**
 * Splash / carregamento inicial Web com o símbolo oficial centralizado
 * sobre fundo #FFFDFC, mantendo proporção e área de respiro.
 */
export default function GlobalLoading() {
  return (
    <main
      aria-busy="true"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center bg-[#FFFDFC] px-6 text-center"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="flex h-28 w-28 items-center justify-center rounded-[32px] bg-[#FFFDFC] p-3 shadow-[0_12px_32px_-10px_rgba(124,58,237,0.18)] ring-1 ring-[#F1F5F9]">
          <BrandIcon size={96} priority alt="BabyCare" />
        </div>
        <div className="space-y-1">
          <p className="text-lg font-extrabold tracking-tight text-[#7C3AED]">
            BabyCare
          </p>
          <p className="text-xs font-medium text-[#64748B]">
            Carregando rotina da família...
          </p>
        </div>
      </div>
    </main>
  );
}
