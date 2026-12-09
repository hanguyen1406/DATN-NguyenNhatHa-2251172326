import React, { useState, useRef, useEffect } from "react";
import {
  LazyLoadImage,
  LazyLoadImageProps,
} from "react-lazy-load-image-component";
import { Button } from "./nettrom/Button";
import Iconify from "./iconify";

type IProps = LazyLoadImageProps;

interface Props extends IProps {
  index?: number;
  disabledEffect?: boolean;
  threshold?: number;
  fullWidth?: boolean;
  dataSaver: boolean;
  onDataSaverChange: () => void;
  maxImageWidth?: number;
  matrixSeed?: number;
  origWidth?: number;
  origHeight?: number;
  isEncrypted?: boolean;
}

export default function MangaImage({
  className = "",
  disabledEffect = false,
  effect = "opacity",
  threshold = 0,
  dataSaver,
  onDataSaverChange,
  maxImageWidth,
  matrixSeed,
  origWidth,
  origHeight,
  isEncrypted,
  src,
  ...other
}: Props) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [imgSrc, setImgSrc] = useState(src);
  const [showRawScrambled, setShowRawScrambled] = useState(false);
  const [decryptedSuccess, setDecryptedSuccess] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const isMatrixEncrypted =
    isEncrypted ||
    (typeof src === "string" && src.includes("/api/images/page/")) ||
    matrixSeed !== undefined;

  React.useEffect(() => {
    setImgSrc(src);
    setError(false);
    setLoaded(false);
    setDecryptedSuccess(false);
  }, [src]);

  // Execute VM Decryption for Encrypted Matrix Images
  useEffect(() => {
    if (!isMatrixEncrypted || !imgSrc) return;

    let active = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = imgSrc;

    img.onload = () => {
      if (!active) return;
      setLoaded(true);

      const vmCore = (window as any).__TRUYEN24H_VM_CORE__;
      const canvas = canvasRef.current;
      if (vmCore && canvas) {
        try {
          const w = origWidth || 500;
          const h = origHeight || 750;
          const seed = matrixSeed || 886500008;

          vmCore.decryptToCanvas(canvas, img, h, w, seed);
          setDecryptedSuccess(true);
        } catch (err) {
          console.error("VM decryption error:", err);
        }
      }
    };

    img.onerror = () => {
      if (active) setError(true);
    };

    return () => {
      active = false;
    };
  }, [imgSrc, isMatrixEncrypted, matrixSeed, origWidth, origHeight]);

  if (error) {
    return (
      <div className="flex flex-col justify-center gap-2 bg-white/10 px-2 py-5">
        <div className="text-center">
          Đã có lỗi khi tải ảnh thứ {(other.index || 0) + 1}
        </div>
        <div className="flex gap-2">
          <Button
            icon={<Iconify icon="fa:refresh" />}
            className="w-full min-w-0"
            onClick={() => {
              setImgSrc(src);
              setError(false);
              setLoaded(false);
            }}
          >
            Tải lại ảnh
          </Button>
          <Button
            icon={
              <Iconify icon={dataSaver ? "fa:caret-down" : "fa:caret-up"} />
            }
            className="w-full min-w-0"
            onClick={() => onDataSaverChange()}
          >
            {dataSaver ? "Tắt chế độ tiết kiệm" : "Bật chế độ tiết kiệm"}
          </Button>
        </div>
      </div>
    );
  }

  // 1. Matrix Encrypted Mode: Renders HTML5 Canvas decoded by VM
  if (isMatrixEncrypted) {
    return (
      <div className={`relative block overflow-hidden mx-auto my-2 ${className}`} style={{ maxWidth: maxImageWidth || "100%" }}>
        {/* Security badge and compare toggle */}
        <div className="flex items-center justify-between px-3 py-1.5 bg-neutral-900/90 text-[11px] text-neutral-300 border-b border-neutral-800 rounded-t-lg">
          <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>
              {decryptedSuccess
                ? "Bảo vệ bởi Máy ảo VM: Đã giải mã ma trận"
                : "Đang giải mã bằng Bytecode VM..."}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowRawScrambled(!showRawScrambled)}
            className="px-2 py-0.5 rounded bg-neutral-800 hover:bg-neutral-700 text-amber-300 text-[10px] font-semibold transition-colors"
          >
            {showRawScrambled ? "Xem ảnh Canvas giải mã" : "Xem ảnh Nhiễu gốc từ Network"}
          </button>
        </div>

        {/* View container */}
        <div className="relative bg-black flex justify-center items-center rounded-b-lg overflow-hidden border border-neutral-800">
          {/* Decrypted Canvas */}
          <canvas
            ref={canvasRef}
            className={`w-full h-auto shadow-2xl transition-opacity duration-300 ${
              showRawScrambled ? "hidden" : "block"
            }`}
          />

          {/* Raw Scrambled Image (when toggled for comparison) */}
          {showRawScrambled && (
            <div className="flex flex-col items-center p-2 text-center space-y-1">
              <span className="text-[10px] font-mono text-amber-400 font-bold uppercase">
                [Ảnh Nhiễu Ma Trận Hoán Vị (Raw Scrambled PNG từ MinIO)]
              </span>
              <img
                src={imgSrc}
                alt="Scrambled Noise"
                className="w-full h-auto max-h-[85vh] object-contain border border-amber-500/30 rounded"
              />
              <span className="text-[10px] text-neutral-500">
                Toàn bộ pixel đã bị xáo trộn hàng cột & chuyển vị. Không thể đọc trực tiếp nếu thiếu ma trận hoán vị!
              </span>
            </div>
          )}

          {!loaded && (
            <div className="absolute inset-0 flex items-center justify-center bg-neutral-900/80 min-h-[300px]">
              <span className="text-xs text-neutral-400 animate-pulse">
                Đang thực thi giải mã trong máy ảo...
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. Standard Manga Image Mode
  return (
    <span
      className={`block overflow-hidden ${loaded ? "min-h-0" : "min-h-[100vh]"} ${className}`}
    >
      {React.createElement(LazyLoadImage as any, {
        wrapperClassName: "block mx-auto",
        effect: disabledEffect ? undefined : effect,
        placeholderSrc: "/images/truyendex-loading.jpg",
        className: "mx-auto h-full object-cover",
        width: maxImageWidth || "100%",
        onLoad: () => setLoaded(true),
        onError: () => {
          if (imgSrc && typeof imgSrc === "string") {
            try {
              const url = new URL(imgSrc);
              if (
                url.hostname !== "uploads.mangadex.org" &&
                url.hostname !== "uploads.mangadex.dev"
              ) {
                url.hostname = "uploads.mangadex.org";
                setImgSrc(url.toString());
                return;
              } else if (url.hostname === "uploads.mangadex.org") {
                url.hostname = "uploads.mangadex.dev";
                setImgSrc(url.toString());
                return;
              }
            } catch (e) {
              console.error(e);
            }
          }
          setError(true);
        },
        threshold: threshold,
        src: imgSrc,
        ...(other as any),
      })}
    </span>
  );
}
