import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Cpu, FileCheck2, ShieldCheck } from "lucide-react";
import { drawStudioLogo } from "./studioLogoDraw";

interface SplashScreenProps {
    /** True while initial health/profile/templates bootstrap is still running. */
    loading: boolean;
    statusText?: string;
    providerLabel?: string;
    compilerName?: string | null;
    onDone: () => void;
    minDurationMs?: number;
    maxDurationMs?: number;
}

const EXIT_MS = 450;
const LOGO_SIZE = 120;
const WORDS = ["Lebenslauf", "Anschreiben", "Bewerbung", "Zeugnis", "Praktikum", "Gehalt", "Zusage!", "Kenntnisse"];
const CONFETTI = ["#7c3aed", "#ec2a8b", "#ff9f1c", "#ffc400", "#f0233c", "#ffffff"];

const vars = (v: Record<string, string | number>) => v as React.CSSProperties;

const CSS = `
.sx{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;overflow:hidden;background:#120c2e;color:#fff;animation:sx-fade .3s both}
.sx-blob{position:absolute;width:60vmax;height:60vmax;border-radius:50%;opacity:.55;background:radial-gradient(circle,var(--c),transparent 65%);animation:sx-drift 7s ease-in-out infinite alternate}
.sx-word{position:absolute;bottom:-40px;font-weight:800;font-size:clamp(.9rem,2vw,1.4rem);color:rgba(255,255,255,.16);animation:sx-rise 9s linear infinite}
.sx-card{position:relative;width:min(92vw,480px);max-height:96vh;overflow-y:auto;box-sizing:border-box;padding:32px 28px 24px;text-align:center;border-radius:28px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(18px);box-shadow:0 30px 80px rgba(0,0,0,.45);animation:sx-pop .6s cubic-bezier(.2,1.5,.4,1) both}
.sx-stage{position:relative;width:170px;height:170px;margin:0 auto;display:grid;place-items:center}
.sx-orbit{position:absolute;inset:4px;border-radius:50%;background:conic-gradient(transparent 20%,#ec2a8b,#ffc400,transparent 80%);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 0);mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 0);animation:sx-spin 1.6s linear infinite}
.sx-ring{position:absolute;inset:25px;border-radius:30px;border:2px solid #ec2a8b;animation:sx-wave 2s ease-out infinite}
.sx-float{position:relative;animation:sx-float 2.4s 1s ease-in-out infinite}
.sx-logo{display:block;filter:drop-shadow(0 12px 24px rgba(236,42,139,.5));animation:sx-drop .9s .1s cubic-bezier(.3,1.6,.5,1) both}
.sx h1{margin:14px 0 6px;font-size:clamp(1.6rem,7vw,2.2rem);color:#fff;line-height:1.15}
.sx-w{display:inline-block;white-space:nowrap;margin:0 .14em}
.sx-l{display:inline-block;animation:sx-letter .6s cubic-bezier(.2,1.8,.4,1) both;animation-delay:calc(.35s + var(--i)*45ms)}
.sx-sub{margin:0;font-size:.85rem;color:rgba(255,255,255,.75);animation:sx-up .5s 1s both}
.sx-track{height:8px;margin:22px 0 12px;border-radius:9px;overflow:hidden;background:rgba(255,255,255,.14)}
.sx-bar{height:100%;border-radius:9px;background:repeating-linear-gradient(115deg,#7c3aed 0 14px,#ec2a8b 14px 28px,#ff9f1c 28px 42px,#ec2a8b 42px 56px);background-size:200% 100%;animation:sx-stripes 1s linear infinite,sx-fill 4s cubic-bezier(.1,.7,.2,1) both}
.sx-bar.done{animation:sx-stripes 1s linear infinite;width:100%}
.sx-row{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:36px}
.sx-status{font:.75rem ui-monospace,monospace;text-align:left;color:rgba(255,255,255,.8);animation:sx-up .35s both}
.sx-btn{display:inline-flex;align-items:center;gap:6px;padding:8px 16px;border:0;border-radius:99px;background:#fff;color:#2a145c;font-weight:700;cursor:pointer;transition:transform .15s}
.sx-btn:hover{transform:scale(1.08)}
.sx-btn:hover svg{animation:sx-nudge .6s infinite}
.sx-btn.ready{animation:sx-beat .8s ease-in-out infinite}
.sx-chips{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:18px}
.sx-chip{display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:99px;font-size:.73rem;background:rgba(255,255,255,.12);animation:sx-up .5s both;animation-delay:calc(1.1s + var(--i)*130ms)}
.sx-bit{position:absolute;left:50%;top:40%;width:8px;height:14px;pointer-events:none;animation:sx-burst .9s cubic-bezier(.1,.7,.4,1) both}
.sx.out{animation:sx-fade ${EXIT_MS}ms reverse forwards}
.sx.out .sx-card{animation:sx-zoom ${EXIT_MS}ms ease-in forwards}
@keyframes sx-fade{from{opacity:0}}
@keyframes sx-drift{to{transform:translate(18vw,12vh) scale(1.3)}}
@keyframes sx-rise{to{transform:translateY(-110vh) rotate(14deg)}}
@keyframes sx-pop{from{opacity:0;transform:translateY(40px) scale(.85)}}
@keyframes sx-zoom{to{opacity:0;transform:scale(1.18)}}
@keyframes sx-spin{to{transform:rotate(360deg)}}
@keyframes sx-wave{from{transform:scale(.9);opacity:.9}to{transform:scale(1.7);opacity:0}}
@keyframes sx-float{50%{transform:translateY(-8px) rotate(3deg)}}
@keyframes sx-drop{from{opacity:0;transform:translateY(-90px) rotate(-200deg) scale(.3)}}
@keyframes sx-letter{from{opacity:0;transform:translateY(28px) rotate(20deg) scale(.4)}}
@keyframes sx-up{from{opacity:0;transform:translateY(10px)}}
@keyframes sx-stripes{to{background-position:112px 0}}
@keyframes sx-fill{from{width:4%}to{width:92%}}
@keyframes sx-nudge{50%{transform:translateX(4px)}}
@keyframes sx-beat{50%{transform:scale(1.1);box-shadow:0 0 0 8px rgba(255,255,255,.15)}}
@keyframes sx-burst{to{opacity:0;transform:translate(var(--x),var(--y)) rotate(540deg)}}
@media (prefers-reduced-motion:reduce){.sx *,.sx{animation:none!important}.sx-bit,.sx-word,.sx-ring{display:none}.sx-bar{width:60%}}
`;

export const SplashScreen: React.FC<SplashScreenProps> = ({
    loading,
    statusText = "Initializing studio...",
    providerLabel = "AI",
    compilerName,
    onDone,
    minDurationMs = 1800,
    maxDurationMs = 4500,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const mountedAtRef = useRef(Date.now());
    const doneRef = useRef(false);
    const exitTimerRef = useRef<number | null>(null);
    const onDoneRef = useRef(onDone);
    onDoneRef.current = onDone;
    const [exiting, setExiting] = useState(false);

    const triggerExit = useCallback(() => {
        if (doneRef.current) return;
        doneRef.current = true;
        setExiting(true);
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            onDoneRef.current();
            return;
        }
        exitTimerRef.current = window.setTimeout(() => onDoneRef.current(), EXIT_MS);
    }, []);

    useEffect(
        () => () => {
            if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
        },
        []
    );

    // Hard fallback so a stuck bootstrap never traps the user
    useEffect(() => {
        const t = window.setTimeout(triggerExit, maxDurationMs);
        return () => window.clearTimeout(t);
    }, [maxDurationMs, triggerExit]);

    useEffect(() => {
        if (loading) return;
        const remaining = Math.max(0, minDurationMs - (Date.now() - mountedAtRef.current));
        const t = window.setTimeout(triggerExit, remaining);
        return () => window.clearTimeout(t);
    }, [loading, minDurationMs, triggerExit]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                e.preventDefault();
                triggerExit();
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [triggerExit]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (!canvas || !ctx) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        canvas.width = canvas.height = Math.round(LOGO_SIZE * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawStudioLogo(ctx, LOGO_SIZE);
    }, []);

    let letter = 0;

    return (
        <div
            className={`sx ${exiting ? "out" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label="Deutsch CV Tailor loading"
        >
            <style>{CSS}</style>

            <div aria-hidden="true">
                <div className="sx-blob" style={vars({ "--c": "#7c3aed", top: "-20vmax", left: "-15vmax" })} />
                <div className="sx-blob" style={vars({ "--c": "#ec2a8b", bottom: "-25vmax", right: "-10vmax", animationDelay: "-3s" })} />
                <div className="sx-blob" style={vars({ "--c": "#ff9f1c", top: "30%", left: "55%", animationDelay: "-5s" })} />
                {WORDS.map((w, i) => (
                    <span key={w} className="sx-word" style={{ left: `${(i * 37) % 92}%`, animationDelay: `${-i * 1.15}s` }}>
                        {w}
                    </span>
                ))}
            </div>

            <div className="sx-card">
                <div className="sx-stage" aria-hidden="true">
                    <div className="sx-ring" />
                    <div className="sx-ring" style={{ animationDelay: "1s" }} />
                    <div className="sx-orbit" />
                    <div className="sx-float">
                        <canvas ref={canvasRef} className="sx-logo" style={{ width: LOGO_SIZE, height: LOGO_SIZE }} />
                    </div>
                </div>

                <h1 aria-label="Deutsch CV Tailor">
                    {["Deutsch", "CV", "Tailor"].map((word) => (
                        <span key={word} className="sx-w" aria-hidden="true">
                            {word.split("").map((ch, i) => (
                                <span key={i} className="sx-l" style={vars({ "--i": letter++ })}>
                                    {ch}
                                </span>
                            ))}
                        </span>
                    ))}
                </h1>
                <p className="sx-sub">Grounded LaTeX compilation, ATS auditing &amp; local-first vault.</p>

                <div className="sx-track">
                    <div className={`sx-bar ${loading ? "" : "done"}`} />
                </div>
                <div className="sx-row">
                    <span key={statusText} className="sx-status" aria-live="polite">{statusText}</span>
                    <button type="button" className={`sx-btn ${loading ? "" : "ready"}`} onClick={triggerExit}>
                        {loading ? "Skip" : "Enter"}
                        <ArrowRight size={14} />
                    </button>
                </div>

                <div className="sx-chips">
                    {[
                        { Icon: ShieldCheck, text: providerLabel },
                        { Icon: Cpu, text: `LaTeX: ${compilerName || "Checking"}` },
                        { Icon: FileCheck2, text: "ATS Ready" },
                    ].map(({ Icon, text }, i) => (
                        <span key={i} className="sx-chip" style={vars({ "--i": i })}>
                            <Icon size={13} />
                            {text}
                        </span>
                    ))}
                </div>
            </div>

            {/* Confetti once bootstrap finishes */}
            {!loading &&
                Array.from({ length: 36 }, (_, i) => {
                    const angle = (i / 36) * Math.PI * 2;
                    const dist = 180 + (i % 5) * 50;
                    return (
                        <span
                            key={i}
                            className="sx-bit"
                            aria-hidden="true"
                            style={vars({
                                background: CONFETTI[i % CONFETTI.length],
                                "--x": `${Math.cos(angle) * dist}px`,
                                "--y": `${Math.sin(angle) * dist}px`,
                            })}
                        />
                    );
                })}
        </div>
    );
};