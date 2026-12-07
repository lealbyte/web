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
        <BrandIcon size={104} priority alt="BabyCare" />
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
