/**
 * Run the CLI that started this npm script with Node. The npm launcher on Windows
 * is a command script and cannot be started directly by execFile or spawn.
 * @param {string[]} args
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {[string, string[]]}
 */
export function npmCommand(args, env = process.env) {
    return env.npm_execpath ? [process.execPath, [env.npm_execpath, ...args]] : ["npm", args];
}
