import { useCallback, useEffect, useRef, useState } from "react";
import { computeStage } from "../utils/llmSession";

/**
 * Runs an abortable elapsed-time ticker that advances multi-stage UI cards
 * (CV import, JD analysis, tailoring, ATS optimization) while awaiting an API call.
 */
export function useTimedProgress<
    TState extends { stage: 1 | 2 | 3 | 4; elapsedSeconds: number },
>() {
    const [state, setState] = useState<TState | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const timerRef = useRef<number | null>(null);

    const stop = useCallback(() => {
        if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
        }
        abortRef.current = null;
        setState(null);
    }, []);

    const cancel = useCallback(() => {
        abortRef.current?.abort();
        stop();
    }, [stop]);

    useEffect(() => cancel, [cancel]);

    const start = useCallback(
        (
            initialState: Omit<TState, "stage" | "elapsedSeconds">,
            timings: [number, number, number] = [2, 6, 12]
        ): AbortSignal => {
            cancel();
            const controller = new AbortController();
            abortRef.current = controller;

            setState({
                ...initialState,
                stage: 1,
                elapsedSeconds: 0,
            } as TState);

            const startMs = Date.now();
            timerRef.current = window.setInterval(() => {
                const elapsedSeconds = Math.floor((Date.now() - startMs) / 1000);
                setState((prev) =>
                    prev
                        ? {
                            ...prev,
                            elapsedSeconds,
                            stage: computeStage(elapsedSeconds, timings),
                        }
                        : null
                );
            }, 500);

            return controller.signal;
        },
        [cancel]
    );

    return { state, start, stop, cancel };
}