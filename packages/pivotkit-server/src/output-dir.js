/*
 * The output directory at start and in check-config: where it can be created, whether the server
 * can write there and which files it may delete. output.js writes reports. output-retention.js prunes them.
 */

import { access, constants, lstat, mkdir, realpath, stat } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { isInside } from "pivotkit-node/files";
import { ConfigError, OUTPUT_DEFAULTS, maxAgeDaysOf, pathOf } from "./config.js";
import { NOTHING_THERE } from "./sources/source-files.js";
import { outputModes } from "./output.js";

/**
 * Why an output directory inside (or holding) an allowed directory is refused: the reason alone,
 * which the start's ConfigError and check-config's PROBLEM line each put their own prefix before.
 */
export const OUTPUT_INSIDE_ALLOWED = "lies inside a directory of files.allowDirs (or holds one): the model could read the reports it was not shown; use a directory outside them";

/**
 * Makes the missing output directory. outputModes: only the server's user reads it, unless
 * output.baseUrl serves it. The log names no path (it never does): the operator knows output.dir.
 * @param {string} wanted
 * @param {Record<string, any>} output  the options' output
 * @param {ReturnType<typeof import("./log.js").createLog>} log
 */
async function makeOutputDir(wanted, output, log) {
    const why = await cannotCreate(wanted);
    if (why) {
        throw new ConfigError(`output.dir: cannot be created: ${whyNot(why)}`);
    }
    await mkdir(wanted, { recursive: true, mode: outputModes(output).dir }).catch((e) => {
        throw new ConfigError(`output.dir: cannot be created: ${whyNot(e?.code)}`);
    });
    log.warn(`the output directory did not exist and was created (mode 0${outputModes(output).dir.toString(8)}${output.baseUrl ? " narrowed by the umask: output.baseUrl is served" : ""}); check output.dir if that was not meant`);
}

/**
 * What the server may delete in the output directory: by age, and the oldest reports to make room.
 * Nothing where the operator's own files lie or may lie; an age limit the operator set is refused in
 * the first case, and off in the second, so a drive that does not answer never stops the start.
 * @param {Record<string, any>} options
 * @param {Awaited<ReturnType<typeof import("./registry.js").createRegistry>>} registry
 * @param {string} dir  the output directory's real path
 * @param {ReturnType<typeof import("./log.js").createLog>} log
 * @returns {Promise<{ maxAgeDays: number, draftMaxAgeDays: number, cleanUp: boolean, unknownFiles: boolean }>}
 */
async function deletionOf(options, registry, dir, log) {
    const { shared, unknown } = await ownFilesIn(options, registry, dir);
    // an age limit deletes only files with the output mark (reportsIn in output-retention.js); where the
    // operator's own files lie, it is refused all the same, so no sweep runs beside them
    for (const key of /** @type {const} */ (["maxAgeDays", "draftMaxAgeDays"])) {
        if (options.output[key] && shared) {
            throw new ConfigError(`output.dir: is the configuration's directory or holds a source, template or token file, which output.${key} could delete with the old reports; give the reports a directory of their own`);
        }
    }
    if (unknown.length) {
        log.warn(unknownOutputText(unknown));
        return { maxAgeDays: 0, draftMaxAgeDays: 0, cleanUp: false, unknownFiles: true };
    }
    if (shared) {
        log.warn(SHARED_OUTPUT_TEXT);
    }
    // the default age limit only where the reports have a directory of their own: a default the
    // operator did not set never keeps the server from starting
    return { maxAgeDays: maxAgeDaysOf(options, shared), draftMaxAgeDays: options.output.draftMaxAgeDays ?? OUTPUT_DEFAULTS.draftMaxAgeDays, cleanUp: !shared, unknownFiles: false };
}

/**
 * The output directory of output.dir, checked and made where it is missing, with its limits: refused
 * where it would hold what the model may not see, or the operator's own files with an age limit.
 * @param {Record<string, any>} options
 * @param {{ registry: Awaited<ReturnType<typeof import("./registry.js").createRegistry>>, log: ReturnType<typeof import("./log.js").createLog>, showPaths: boolean }} how
 */
export async function outputOf(options, { registry, log, showPaths }) {
    const wanted = pathOf(options, options.output.dir);
    // only ENOENT is a missing directory: any other error (a name too long, a symbolic link
    // loop) is refused with its reason, as check-config reports it
    const found = await entryOf(wanted);
    if (found.code) {
        throw new ConfigError(`output.dir: ${outputRefusal(found.code, options.output.create !== false)}`);
    }
    const missing = !found.info;
    if (missing && (await entryOf(wanted, lstat)).info) {
        throw new ConfigError("output.dir: a symbolic link to nothing (its target does not exist)");
    }
    if (missing && options.output.create === false) {
        throw new ConfigError("output.dir: not found (create it first, or leave output.create on)");
    }
    // where the directory is or will be, checked before anything is made, so a refused start
    // leaves nothing behind
    const planned = missing ? await plannedPath(wanted) : await realpath(wanted).catch(() => null);
    if (!planned || (!missing && !(await stat(planned).catch(() => null))?.isDirectory())) {
        throw new ConfigError("output.dir: not a directory");
    }
    // a directory the model may read files from must not hold what it may not see: the results
    const insideAllowed = (path) => registry.allow.some((allowed) => isInside(path, allowed) || isInside(allowed, path));
    if (insideAllowed(planned)) {
        throw new ConfigError(`output.dir: ${OUTPUT_INSIDE_ALLOWED}`);
    }
    if (missing) {
        await makeOutputDir(wanted, options.output, log);
    }
    // a link changed between mkdir and here leaves no real path: refused with its reason
    const dir = await realpath(wanted).catch((e) => {
        throw new ConfigError(`output.dir: ${outputRefusal(e?.code, missing)}`);
    });
    // what was made may have come out elsewhere (a link changed in between): checked again. The
    // directories just made stay: deleting them here could hit something that is not ours (the
    // same link may have moved again), and empty directories hold nothing the model could read
    if (insideAllowed(dir)) {
        throw new ConfigError(`output.dir: ${OUTPUT_INSIDE_ALLOWED}`);
    }
    const deletes = await deletionOf(options, registry, dir, log);
    const refused = await notWritable(dir);
    if (refused === "EROFS") {
        log.warn(`${notWritableText(refused)}; every report will fail with NO_OUTPUT until then`);
    } else if (refused) {
        log.warn("output.dir is not writable by the server's user: every report will fail with NO_OUTPUT until its owner or mode is fixed");
    }
    return { dir, baseUrl: options.output.baseUrl ?? null, maxFiles: options.output.maxFiles ?? OUTPUT_DEFAULTS.maxFiles, maxMb: options.output.maxMb ?? OUTPUT_DEFAULTS.maxMb, ...deletes, showPath: showPaths };
}

/** The words for the file system error codes a directory made at start meets (permissions apart). */
const WHY_NOT = new Map([
    ["ENOTDIR", "a part of the path is a file"],
    ["EEXIST", "something that is not a directory already exists at the path"],
    ["EROFS", "the file system is read-only"],
    ["ENOENT", "a symbolic link in the path points to nothing"],
    ["ELOOP", "a symbolic link in the path leads in a loop"],
    ["ENAMETOOLONG", "a name in the path is longer than the file system allows"]
]);

/**
 * Why a directory cannot be made or read, in words, from a file system error's code; any other code
 * is kept in a neutral sentence, so the operator can still look it up.
 * @param {string | null | undefined} code
 */
export const whyNot = (code) => (code === "EACCES" || code === "EPERM" ? `permission denied for the user ${process.getuid?.() ?? ""} the server runs as` : (WHY_NOT.get(String(code)) ?? `the file system refused it (${code ?? "unknown error"})`));

/**
 * Why output.dir cannot be used, the same at start and in check-config: "cannot be created" where
 * the start would make it, "cannot be examined" where it would not (output.create false, or it
 * exists), with the reason in words.
 * @param {string | null | undefined} code
 * @param {boolean} creating
 */
export const outputRefusal = (code, creating) => `${creating ? "cannot be created" : "cannot be examined"}: ${whyNot(code)}`;

/**
 * A path's entry in the file system: its stats, or why there are none. Only ENOENT means nothing is
 * there (info and code null); any other error's code (a name too long, a symbolic link loop, a part
 * of the path a file) is a problem with its own reason, not a missing path.
 * @param {string} path
 * @param {typeof stat} [how]  stat follows symbolic links, lstat looks at the link itself
 * @returns {Promise<{ info: import("node:fs").Stats | null, code: string | null }>}
 */
export const entryOf = (path, how = stat) => how(path).then((info) => ({ info, code: null }), (e) => ({ info: null, code: e?.code === "ENOENT" ? null : String(e?.code ?? "unknown error") }));

/**
 * Whether a missing directory can be made with mkdir -p: the code that keeps it from being made
 * (its nearest existing ancestor not a writable directory), or null.
 * @param {string} path
 * @returns {Promise<string | null>}
 */
export async function cannotCreate(path) {
    for (let dir = dirname(path); ; ) {
        const { info, code } = await entryOf(dir);
        if (code) {
            return code;
        }
        if (info) {
            return !info.isDirectory() ? "ENOTDIR" : (await writable(dir)) ? null : "EACCES";
        }
        // a link whose target is missing: mkdir -p cannot go through it
        const link = await entryOf(dir, lstat);
        if (link.info || link.code) {
            return link.code ?? "ENOENT";
        }
        const up = dirname(dir);
        if (up === dir) {
            return "ENOENT";
        }
        dir = up;
    }
}

/**
 * Where a missing directory will be once made: the real path of its nearest existing ancestor with
 * the rest of the path after it.
 * @param {string} path
 */
export async function plannedPath(path) {
    const rest = [];
    for (let dir = path; ; ) {
        const real = await realpath(dir).catch(() => null);
        if (real) {
            return join(real, ...rest.reverse());
        }
        const up = dirname(dir);
        if (up === dir) {
            return path;
        }
        rest.push(basename(dir));
        dir = up;
    }
}

/** The file system call tests replace (a read-only file system). */
export const outputMeans = { access };

/** Why the server's user may not create files in a directory (an error code), or null. */
export const notWritable = (dir) => outputMeans.access(dir, constants.W_OK).then(() => null, (e) => String(e?.code ?? "EACCES"));

/** Whether the server's user may create files in a directory. */
export const writable = async (dir) => (await notWritable(dir)) === null;

/**
 * What the start and check-config say of an output directory the server cannot write: a read-only
 * file system (a container's --read-only root without a volume there) needs a volume, else its owner
 * or mode.
 * @param {string} code  of notWritable
 */
export const notWritableText = (code) => (code === "EROFS" ? "output.dir is on a read-only file system (for example a container started with --read-only and no volume there): mount a writable volume at output.dir" : `output.dir is not writable by the user ${process.getuid?.() ?? ""} the server runs as`);

/** What the start and check-config say of an output directory that holds the operator's own files. */
export const SHARED_OUTPUT_TEXT = "output.dir is the configuration's directory or holds a source, template or token file: reports there are never deleted to make room, so a full directory refuses new ones; give the reports a directory of their own";

/** What the start and check-config say where the operator's own files cannot be looked up, so they may lie in the output directory. */
export const unknownOutputText = (names) => `output.dir: it may hold files of yours, since these cannot be looked up: ${names.join(", ")}. Until a start that can, no report is deleted, by age or to make room, so a full directory refuses new ones`;

/**
 * Whether a directory holds the operator's own files: a source file, print template, view file or
 * token file, a folder of views, or the configuration (the base directory: a configuration file's
 * directory, unless it sets baseDir). The sources' files are looked up with a time limit
 * (registry.check). One that cannot be looked up may lie here, so `unknown` names it by its option, and
 * nothing may be deleted then either.
 * @param {import("./config.js").ServerOptions} options
 * @param {{ check: () => Promise<Array<{ id: string, real: string | null, cause?: string }>> }} registry
 * @param {string} dir  its real path
 * @returns {Promise<{ shared: boolean, unknown: string[] }>}
 */
export async function ownFilesIn(options, registry, dir) {
    /** Each file, and each folder (true), by the option that names it. @type {any[][]} */
    const named = [
        ...Object.entries(options.sources ?? {}).flatMap(([id, s]) => [
            [`sources.${id}.template`, s.template],
            ...Object.entries(s.views ?? {}).map(([name, view]) => [`sources.${id}.views.${name}`, view]),
            // a folder of named views is the operator's itself
            [`sources.${id}.viewsDir`, s.viewsDir, true]
        ]),
        ["output.template", options.output?.template],
        ...(options.auth?.tokens ?? []).map((t, i) => [`auth.tokens[${i}].file`, t.file]),
        ["baseDir", options.baseDir && resolve(options.baseDir), true]
    ].filter(([, path]) => typeof path === "string");
    const checked = (await registry.check()).map((s) => ({ name: `sources.${s.id}.file`, dir: s.real === null ? null : dirname(s.real), unknown: Boolean(s.cause) }));
    const others = named.map(async ([name, path, folder]) => {
        try {
            const real = await realpath(pathOf(options, path));
            return { name, dir: folder ? real : dirname(real), unknown: false };
        } catch (e) {
            return { name, dir: null, unknown: !NOTHING_THERE.has(e?.code) };
        }
    });
    const own = [...checked, ...(await Promise.all(others))];
    const shared = own.some((f) => f.dir === dir);
    return { shared, unknown: shared ? [] : own.filter((f) => f.unknown).map((f) => f.name) };
}
