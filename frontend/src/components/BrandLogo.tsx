interface BrandLogoProps {
  className?: string;
  priority?: boolean;
}

export function BrandLogo({
  className = "h-8 w-auto",
  priority = false,
}: BrandLogoProps) {
  return (
    <img
      src="/logo-ternaksiaga.png"
      alt="TernakSiaga"
      width={1005}
      height={249}
      draggable={false}
      fetchPriority={priority ? "high" : "auto"}
      className={`block shrink-0 select-none object-contain ${className}`}
    />
  );
}
