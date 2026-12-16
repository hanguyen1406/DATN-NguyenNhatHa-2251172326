import { ShieldCheck } from "lucide-react";

interface Truyen24hLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function Truyen24hLogo({ size = "md", className = "" }: Truyen24hLogoProps) {
  const iconBox =
    size === "lg"
      ? "h-11 w-11 rounded-xl"
      : size === "sm"
        ? "h-7 w-7 rounded-lg"
        : "h-9 w-9 rounded-xl";
  const iconSize = size === "lg" ? "h-6 w-6" : size === "sm" ? "h-4 w-4" : "h-5 w-5";
  const textSize =
    size === "lg" ? "text-2xl" : size === "sm" ? "text-base" : "text-xl";

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-amber-500 via-orange-500 to-rose-600 text-white shadow-md shadow-orange-500/25 ${iconBox}`}
      >
        <ShieldCheck className={iconSize} aria-hidden="true" />
      </span>
      <span className={`font-extrabold tracking-tight leading-none ${textSize}`}>
        <span className="text-white">Truyen</span>
        <span className="bg-gradient-to-r from-amber-400 to-orange-500 bg-clip-text text-transparent">
          24h
        </span>
      </span>
    </span>
  );
}
