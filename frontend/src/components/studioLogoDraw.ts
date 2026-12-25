// A CV that jumps for joy: a tilted page with a big smiling Ü.
// Black U, red dot, gold dot. Drawn on a 100 x 100 grid, scaled to any size.

type Ctx = CanvasRenderingContext2D;

const INK = "#17103a";
const CRIMSON = "#f0233c";
const GOLD = "#ffc400";

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function dot(ctx: Ctx, x: number, y: number, r: number, color: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
}

function drawFourPointSpark(
    ctx: Ctx,
    cx: number,
    cy: number,
    outerR: number,
    innerR: number,
    rotation = 0
) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const angle = (i * Math.PI) / 4 - Math.PI / 2 + rotation;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
}

function parseHexRgb(hex: string): { r: number; g: number; b: number } {
    const clean = hex.trim().replace(/^#/, "");
    if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(clean)) {
        return { r: 29, g: 78, b: 216 };
    }
    const full =
        clean.length === 3
            ? clean
                .split("")
                .map((c) => c + c)
                .join("")
            : clean;
    return {
        r: parseInt(full.slice(0, 2), 16),
        g: parseInt(full.slice(2, 4), 16),
        b: parseInt(full.slice(4, 6), 16),
    };
}

export function drawStudioLogo(ctx: Ctx, size: number, accent = "#1d4ed8") {
    const s = Math.max(16, size);
    const u = s / 100;
    const rgb = parseHexRgb(accent);

    ctx.save();
    ctx.clearRect(0, 0, s, s);
    ctx.scale(u, u);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // 1. Dark-royal command housing + electric accent flare
    box(ctx, 1, 1, 98, 98, 26);
    ctx.save();
    ctx.clip();

    const bg = ctx.createLinearGradient(0, 100, 100, 0);
    bg.addColorStop(0, "#080e1b");
    bg.addColorStop(0.42, accent);
    bg.addColorStop(0.78, "#ec2a8b");
    bg.addColorStop(1, "#ff9f1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 100, 100);

    // Subtle corner glow + drafting grid lines
    const aura = ctx.createRadialGradient(84, 16, 2, 84, 16, 56);
    aura.addColorStop(0, "rgba(255, 243, 107, 0.35)");
    aura.addColorStop(1, "rgba(255, 243, 107, 0)");
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, 100, 100);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
    ctx.lineWidth = 1;
    for (let g = 20; g < 100; g += 20) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, 100);
        ctx.moveTo(0, g);
        ctx.lineTo(100, g);
        ctx.stroke();
    }

    // 2. Multi-layered speed trails & launch arc
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(5, 81);
    ctx.lineTo(22, 69);
    ctx.moveTo(12, 92);
    ctx.lineTo(32, 78);
    ctx.stroke();

    ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.55)`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(4, 65);
    ctx.lineTo(16, 57);
    ctx.stroke();

    // 3. Ghost under-sheet for stacked editorial depth
    ctx.save();
    ctx.translate(47, 54);
    ctx.rotate(0.05);
    box(ctx, -29, -36, 58, 72, 6);
    ctx.fillStyle = "rgba(226, 232, 240, 0.32)";
    ctx.fill();
    ctx.restore();

    // 4. Tilted CV page jumping up-right
    ctx.save();
    ctx.translate(53, 49);
    ctx.rotate(0.14);
    ctx.shadowColor = "rgba(8, 14, 27, 0.48)";
    ctx.shadowBlur = 11 * u;
    ctx.shadowOffsetX = -3 * u;
    ctx.shadowOffsetY = 6 * u;

    ctx.beginPath();
    ctx.moveTo(-29, -36);
    ctx.lineTo(14, -36);
    ctx.lineTo(29, -21);
    ctx.lineTo(29, 36);
    ctx.lineTo(-29, 36);
    ctx.closePath();
    const paper = ctx.createLinearGradient(-29, -36, 29, 36);
    paper.addColorStop(0, "#ffffff");
    paper.addColorStop(1, "#eef2ff");
    ctx.fillStyle = paper;
    ctx.fill();
    ctx.shadowColor = "transparent";

    // Crisp page rim
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Folded corner flap + crease shadow
    ctx.beginPath();
    ctx.moveTo(14, -36);
    ctx.lineTo(14, -21);
    ctx.lineTo(29, -21);
    ctx.closePath();
    ctx.fillStyle = "#c7d2fe";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(14, -21);
    ctx.lineTo(29, -21);
    ctx.strokeStyle = "rgba(23, 16, 58, 0.22)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Micro German-flag ribbon tucked along top-left margin
    ctx.fillStyle = INK;
    ctx.fillRect(-20, -29, 7, 2.4);
    ctx.fillStyle = CRIMSON;
    ctx.fillRect(-13, -29, 7, 2.4);
    ctx.fillStyle = GOLD;
    ctx.fillRect(-6, -29, 7, 2.4);

    // The big smiling Ü (with subtle highlight on the ink stroke)
    ctx.beginPath();
    ctx.moveTo(-16, -8);
    ctx.lineTo(-16, 7);
    ctx.arc(0, 7, 16, Math.PI, 0, true);
    ctx.lineTo(16, -8);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 11;
    ctx.stroke();

    // Rosy cheek blushes for extra joy
    dot(ctx, -21, 14, 4.2, "rgba(240, 35, 60, 0.22)");
    dot(ctx, 21, 14, 4.2, "rgba(255, 196, 0, 0.28)");

    // Red & gold umlaut dots with specular highlights
    dot(ctx, -13, -23, 6.8, CRIMSON);
    dot(ctx, -15, -25, 2.1, "rgba(255, 255, 255, 0.65)");
    dot(ctx, 7, -23, 6.8, GOLD);
    dot(ctx, 5, -25, 2.1, "rgba(255, 255, 255, 0.72)");

    // Editorial ATS lines on larger sizes
    if (s >= 48) {
        box(ctx, -20, 26, 40, 3.4, 1.7);
        ctx.fillStyle = "#94a3b8";
        ctx.fill();
        box(ctx, -14, 32, 26, 2.4, 1.2);
        ctx.fillStyle = "#cbd5e1";
        ctx.fill();
    }
    ctx.restore();

    // 5. "Hired!" 4-point spark + satellite confetti glint
    if (s >= 28) {
        ctx.save();
        ctx.shadowColor = "rgba(255, 243, 107, 0.85)";
        ctx.shadowBlur = 8 * u;
        drawFourPointSpark(ctx, 85, 17, 13.5, 4.2, 0.12);
        ctx.fillStyle = "#fff36b";
        ctx.fill();
        ctx.restore();

        dot(ctx, 92, 34, 2.4, "#ffffff");
        dot(ctx, 71, 9, 2.1, "#fff36b");
    }

    ctx.restore();

    // 6. Outer glass-royal frame border
    box(ctx, 1, 1, 98, 98, 26);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.restore();
}

export function createStudioLogoDataUrl(size = 64, accent = "#1d4ed8"): string {
    if (typeof document === "undefined") return "";
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    drawStudioLogo(ctx, size, accent);
    return canvas.toDataURL("image/png");
}