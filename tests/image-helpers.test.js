// The image's test steps share the runner's shell helpers (#1518). Exercise the helpers in Bash
// with stand-ins for Docker and sleep. The workflow itself tests the image on both platforms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

/** Source the same file as the runner. One line for each argument lets the test see lost quotes. */
function run(script, status = 0) {
    const input = `
        docker() { printf '%s\\n' "$@"; }
        sleep() { echo "slept $1"; }
        . ./docker/image-test.sh
        ${script}
    `;
    const result = spawnSync("bash", ["-eu", "-s"], { input, cwd: new URL("../", import.meta.url), encoding: "utf8" });
    assert.equal(result.status, status, result.stderr);
    return result.stdout.trim().split("\n");
}

test("each start keeps its arguments, the hardened one drops capabilities and forbids new privileges", () => {
    const common = ["run", "-d", "--name", "pk", "--read-only", "--tmpfs", "/tmp"];
    const args = '-v "/a b:/config:ro" pivotkit:test serve --host 0.0.0.0';
    const tail = ["-v", "/a b:/config:ro", "pivotkit:test", "serve", "--host", "0.0.0.0"];
    assert.deepEqual(run(`run_read_only pk ${args}`), [...common, ...tail]);
    assert.deepEqual(run(`run_hardened pk ${args}`), [...common, "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true", ...tail]);
    run("docker() { return 7; }; run_hardened pk pivotkit:test", 7);
});

test("the waits check health or the started log line, retry at their own interval and show logs on timeout", () => {
    const probe = `ready=no
        sleep() { echo "slept $1"; ready=yes; }
        docker() {
            if [ "$ready" = yes ]; then
                case "$*" in
                    'inspect --format {{.State.Health.Status}} pk') echo healthy ;;
                    'logs pk') echo '{"event":"started"}' >&2 ;;
                esac
            fi
        }`;
    assert.deepEqual(run(`${probe}; wait_healthy pk`), ["slept 2"]);
    assert.deepEqual(run('ready=no; sleep() { echo "slept $1"; ready=yes; }; docker() { test "$ready" = yes && echo healthy; }; wait_healthy pk'), ["slept 2"]);
    assert.deepEqual(run(`${probe}; wait_started pk`), ["slept 1"]);
    for (const [command, seconds] of [["wait_healthy", 2], ["wait_started", 1]]) {
        const out = run(`${command} pk; echo continued`, 1);
        assert.deepEqual(out.filter((line) => line.startsWith("slept")), Array(30).fill(`slept ${seconds}`));
        assert.deepEqual(out.slice(-2), ["logs", "pk"]);
    }
});

test("a token is masked on the runner's stdout, assigned intact and never used after a failed read", () => {
    const script = `docker() { test "$*" = "exec pk pivotkit-server token show admin" && echo "-test"; }
        read_masked raced show_admin pk
        test "$raced" = "-test"`;
    assert.deepEqual(run(script), ["::add-mask::-test"]);
    const failed = run("docker() { echo partial; return 7; }; read_masked token show_admin pk; echo continued", 7);
    assert.deepEqual(failed, [""]);
});

test("a step's final check still runs after the last sleep and a failed inspect stops the operator's step", () => {
    const late = `elapsed=0
        sleep() { elapsed=$((elapsed + $1)); }
        ready() { test "$elapsed" = "$1"; }
        before_check 1 ready "$1"
        ready "$1"`;
    run(`set -- 30; ${late}`);
    run(`set -- 31; ${late}`, 1);
    run("docker() { return 7; }; before_check 2 healthy pivotkit; echo continued", 7);
});
