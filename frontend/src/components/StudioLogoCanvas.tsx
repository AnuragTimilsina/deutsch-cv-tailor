import React, { useEffect, useRef } from "react";
import { drawStudioLogo } from "./studioLogoDraw";

interface StudioLogoProps {
    size?: number;
    accent?: string;
}

export const StudioLogoCanvas: React.FC<StudioLogoProps> = ({
    size = 38,
    accent = "#60a5fa",
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawStudioLogo(ctx, size, accent);
    }, [size, accent]);

    return (
        <canvas
            ref={canvasRef}
            aria-label="Deutsch CV Tailor logo"
            role="img"
            style={{
                width: size,
                height: size,
                display: "block",
                borderRadius: Math.round(size * 0.26),
                flexShrink: 0,
            }}
        />
    );
};