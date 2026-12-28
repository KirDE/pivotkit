# Sourced by the Bash steps of image.yml on the runner. The caller supplies the container name,
# any further Docker flags, the image and its command, in that order.
run_read_only() {
    docker run -d --name "$1" --read-only --tmpfs /tmp "${@:2}"
}

run_hardened() {
    run_read_only "$1" --cap-drop ALL --security-opt no-new-privileges:true "${@:2}"
}

# Poll every one or two seconds. Some steps always make their own final check, even after the
# last sleep. The other steps fail here on timeout, with the container's logs.
poll() {
    local delay=$1 attempt
    shift
    for attempt in {1..30}; do
        "$@" && return 0
        sleep "$delay"
    done
    return 1
}

before_check() {
    poll "$@" || :
}

healthy() {
    local status code
    status="$(docker inspect --format '{{.State.Health.Status}}' "$1")" || {
        code=$?
        # A first start retries the inspect too. The operator's check fails on an inspect error.
        if [ "${2-}" = retry ]; then return 1; fi
        exit "$code"
    }
    test "$status" = healthy
}

wait_healthy() {
    poll 2 healthy "$1" retry && return 0
    docker logs "$1"
    return 1
}

started() {
    docker logs "$1" 2>&1 | grep -q '"started"'
}

wait_started() {
    poll 1 started "$1" && return 0
    echo "::error::$1 did not start within 30 seconds"
    docker logs "$1"
    return 1
}

show_admin() {
    docker exec "$1" pivotkit-server token show admin
}

# Assign the named variable in the calling shell. Capturing this function's output would hide the
# mask command from the runner. Keep a failed read's status, even if it wrote part of a token.
read_masked() {
    local variable=$1 value
    shift
    value="$("$@")" || return "$?"
    printf '::add-mask::%s\n' "$value"
    printf -v "$variable" '%s' "$value"
}
