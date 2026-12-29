// Sample the sum of the resident sets of a Playwright browser and its descendants. It excludes
// the benchmark runner and workbook generator but can count a shared page more than once.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";

/** Free bytes to keep before starting and while running. macOS can reclaim memory that freemem omits. */
export function memoryReserve(large, freeMiB) {
    const MiB = 1024 ** 2;
    if (freeMiB === undefined) {
        return { start: (large ? 13 : 2) * 1024 * MiB, keep: (large ? 10 : 1) * 1024 * MiB };
    }
    const keep = Number(freeMiB) * MiB;
    if (!/^[1-9]\d*$/.test(freeMiB) || !Number.isSafeInteger(2 * keep)) {
        throw new Error("PIVOTKIT_BENCH_FREE_MIB must be a positive number of whole MiB");
    }
    return { start: 2 * keep, keep };
}

// Keep one sampler alive, to avoid starting PowerShell for every sample. Ask only for numeric
// process ids, parent ids and working set sizes. ps reports KiB, Windows reports bytes.
const WINDOWS = `
while ($true) {
    Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,WorkingSetSize | ForEach-Object {
        "$($_.ProcessId) $($_.ParentProcessId) $($_.WorkingSetSize)"
    }
    "end"
    Start-Sleep -Milliseconds 250
}`;
const UNIX = "while ps -ax -o pid=,ppid=,rss=; do echo end; sleep 0.25; done";

/** @param {number[][]} entries @param {number} root */
function treeBytes(entries, root) {
    const children = new Map();
    const sizes = new Map();
    for (const [pid, parent, rss] of entries) {
        if (!children.has(parent)) children.set(parent, []);
        children.get(parent).push(pid);
        sizes.set(pid, rss);
    }
    let bytes = 0;
    const queue = new Set([root]);
    for (const pid of queue) {
        bytes += sizes.get(pid) ?? 0;
        for (const child of children.get(pid) ?? []) queue.add(child);
    }
    return bytes * (process.platform === "win32" ? 1 : 1024);
}

/** Wait for the first observation, then sample until stopped. @param {number} pid */
export async function watchBrowser(pid) {
    const sampler = process.platform === "win32"
        ? spawn("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", WINDOWS], { windowsHide: true })
        : spawn("sh", ["-c", UNIX]);
    const lines = createInterface({ input: sampler.stdout });
    let entries = [];
    let before = 0;
    let peak = 0;
    let samples = 0;
    const ready = Promise.withResolvers();
    let finishing = false;
    let complete = false;
    const closed = once(sampler, "close").catch(ready.reject);
    const timeout = setTimeout(() => ready.reject(new Error("No browser memory samples")), 10_000);
    sampler.on("close", () => ready.reject(new Error("Browser memory sampler stopped")));
    lines.on("line", (line) => {
        if (line !== "end") {
            entries.push(line.trim().split(/\s+/).map(Number));
            return;
        }
        const bytes = treeBytes(entries, pid);
        entries = [];
        if (!bytes) return;
        before ||= bytes;
        peak = Math.max(peak, bytes);
        samples++;
        if (finishing) {
            complete = true;
            sampler.kill();
        }
        ready.resolve();
    });
    try {
        await ready.promise;
    } catch (error) {
        sampler.kill();
        throw error;
    } finally {
        clearTimeout(timeout);
    }
    return async () => {
        // Include one last observation after the preview has appeared, even for a short read.
        finishing = true;
        const abort = setTimeout(() => sampler.kill(), 2_000);
        await closed;
        clearTimeout(abort);
        if (!complete) throw new Error("Missing final browser memory sample");
        return { before, peak, samples };
    };
}
