"use client";

import React from "react";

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
}: PixelatedImageProps) {
    if (!src) return null;

    return (
        <div className={`relative w-full h-full overflow-hidden ${className}`}>
            <img
                src={src}
                alt={alt}
                className="w-full h-full object-cover"
                style={{
                    filter: "blur(3px) contrast(130%) brightness(95%)",
                    transform: "scale(1.08)",
                }}
            />
            {/* Mosaic Cube Grid Overlay */}
            <div
                className="absolute inset-0 pointer-events-none"
                style={{
                    backgroundImage: `
                        linear-gradient(to right, rgba(0,0,0,0.25) 1px, transparent 1px),
                        linear-gradient(to bottom, rgba(0,0,0,0.25) 1px, transparent 1px)
                    `,
                    backgroundSize: "6px 6px",
                }}
            />
        </div>
    );
}
