import Image from "next/image";

interface BrandIconProps {
  size?: number;
  className?: string;
  priority?: boolean;
  alt?: string;
}

/**
 * Símbolo oficial BabyCare (bebê acolhido pelo coração, traço pink com detalhes
 * lilás, turquesa, amarelo e coral). Mantém sempre proporção 1:1 sem esticar.
 */
export function BrandIcon({
  size = 40,
  className = "",
  priority = false,
  alt = "Ícone oficial BabyCare",
}: BrandIconProps) {
  const src = size > 96 ? "/brand/babycare-icon-web.png" : "/icon-192.png";

  return (
    <Image
      src={src}
      alt={alt}
      width={size}
      height={size}
      priority={priority}
      className={`shrink-0 object-contain drop-shadow-[0_4px_10px_rgba(23,37,84,0.10)] ${className}`}
    />
  );
}
