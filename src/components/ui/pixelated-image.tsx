"use client";

import React, { useEffect, useRef, useState } from "react";

interface PixelatedImageProps {
    src: string;
    alt?: string;
    className?: string;
    sampleSize?: number;
}

export function PixelatedImage({
    src,
    alt = "",
    className = "",
    sampleSize = 12,
}: PixelatedImageProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [useFallback, setUseFallback] = useState(false);

    useEffect(() => {
        if (!src) return;
        setUseFallback(false);
        const img = new Image();
        img.crossOrigin = "anonymous";

        img.onload = () => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;

            // Center crop to 1:1 aspect ratio
            const minDim = Math.min(img.width, img.height);
            const sx = (img.width - minDim) / 2;
            const sy = (img.height - minDim) / 2;

            // Downsample to small cube grid
            const tempCanvas = document.createElement("canvas");
            tempCanvas.width = sampleSize;
            tempCanvas.height = sampleSize;
            const tempCtx = tempCanvas.getContext("2d");
            if (!tempCtx) return;

            tempCtx.drawImage(img, sx, sy, minDim, minDim, 0, 0, sampleSize, sampleSize);

            // Upscale to canvas size without smoothing for crisp mosaic cubes across the entire circle
            ctx.imageSmoothingEnabled = false;
            (ctx as any).mozImageSmoothingEnabled = false;
            (ctx as any).webkitImageSmoothingEnabled = false;
            (ctx as any).msImageSmoothingEnabled = false;

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(tempCanvas, 0, 0, sampleSize, sampleSize, 0, 0, canvas.width, canvas.height);
        };

        img.onerror = () => {
            setUseFallback(true);
        };

        img.src = src;
    }, [src, sampleSize]);

    if (useFallback) {
        return (
            <div className={`relative w-full h-full overflow-hidden ${className}`}>
                <img src={src} alt={alt} className="w-full h-full object-cover blur-sm" />
                <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                        backgroundImage: `
                            linear-gradient(to right, rgba(0,0,0,0.2) 1px, transparent 1px),
                            linear-gradient(to bottom, rgba(0,0,0,0.2) 1px, transparent 1px)
                        `,
                        backgroundSize: '8px 8px',
                    }}
                />
            </div>
        );
    }

    return (
        <div className={`relative w-full h-full overflow-hidden ${className}`}>
            <canvas
                ref={canvasRef}
                width={128}
                height={128}
                className="w-full h-full block object-cover"
                style={{
                    imageRendering: "pixelated",
                    width: "100%",
                    height: "100%",
                    display: "block",
                }}
                aria-label={alt}
            />
        </div>
    );
}
