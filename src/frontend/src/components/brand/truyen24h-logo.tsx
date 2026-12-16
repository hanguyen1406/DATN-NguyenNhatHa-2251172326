interface Truyen24hLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function Truyen24hLogo({ size = "md", className = "" }: Truyen24hLogoProps) {
  const imgSize =
    size === "lg"
      ? "h-14 w-14"
      : size === "sm"
        ? "h-9 w-9"
        : "h-11 w-11";
  const textSize =
    size === "lg" ? "text-2xl" : size === "sm" ? "text-base" : "text-xl";

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <img
        src="/images/truyen24h-logo.png"
        alt="Truyen24h Logo"
        className={`shrink-0 scale-125 object-contain drop-shadow-sm ${imgSize}`}
      />
      <span className={`font-extrabold tracking-tight leading-none ${textSize}`}>
        <span className="text-white">Truyen</span>
        <span className="bg-gradient-to-r from-amber-400 to-orange-500 bg-clip-text text-transparent">
          24h
        </span>
      </span>
    </span>
  );
}
