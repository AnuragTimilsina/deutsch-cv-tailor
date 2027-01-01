import { useCallback, useMemo, useState } from "react";
import { clearLogs, fetchLogs } from "../api/client";
import type { ActivityLogEntry } from "../types";

/** Manages backend diagnostics log state, drawer visibility, and severity counts. */
export function useDiagnosticsLogs() {
    const [logsOpen, setLogsOpen] = useState(false);
    const [logs, setLogs] = useState<ActivityLogEntry[]>([]);

    const refreshLogs = useCallback(async () => {
        try {
            setLogs(await fetchLogs(50));
        } catch {
            // Ignore if backend is unreachable
        }
    }, []);

    const handleClearLogs = useCallback(async () => {
        try {
            await clearLogs();
            setLogs([]);
        } catch {
            // Ignore
        }
    }, []);

    const toggleLogs = useCallback(() => {
        setLogsOpen((prev) => {
            const next = !prev;
            if (next) void refreshLogs();
            return next;
        });
    }, [refreshLogs]);

    const { errorCount, warningCount } = useMemo(
        () => ({
            errorCount: logs.filter((l) => l.level === "error").length,
            warningCount: logs.filter((l) => l.level === "warning").length,
        }),
        [logs]
    );

    return {
        logs,
        setLogs,
        logsOpen,
        setLogsOpen,
        toggleLogs,
        refreshLogs,
        handleClearLogs,
        errorCount,
        warningCount,
    };
}