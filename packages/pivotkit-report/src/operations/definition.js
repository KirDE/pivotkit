// Check the input of every operation before running it.
import { checkInput } from "./check-input.js";

/**
 * Check each input before it reaches the operation, also for a front end without a validator.
 * @param {import("../operations.js").Operation} op
 */
export function defineOperation(op) {
    const run = op.run;
    op.run = async (input, env) => {
        checkInput(op.input, input);
        return run(input, env);
    };
    return Object.freeze(op);
}
