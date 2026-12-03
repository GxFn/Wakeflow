import { OperationAbortedError, signalOptions } from "../../foundation/node/abort-signal.js";
import { HOST_HOOK_RECORDS_MAXIMUM, readHostHookObservations, } from "../../kernel/hook-observations.js";
import { switchedByRecords } from "./window-facts.js";
import { createWindowSessionFactsBuilder } from "./window-session-facts.js";
export async function windowSwitchedByRecords(input) {
    if (input.transport.clearedSessionRebind !== "helper-observation")
        return false;
    try {
        const facts = createWindowSessionFactsBuilder(HOST_HOOK_RECORDS_MAXIMUM);
        for (const event of ["session-start", "session-end"]) {
            const read = await readHostHookObservations(input.root, input.hostId, { event, limit: HOST_HOOK_RECORDS_MAXIMUM }, signalOptions(input.signal));
            if (!read.complete || read.unreadable > 0)
                return false;
            for (const record of read.records)
                facts.add(record);
        }
        return switchedByRecords(facts.build(), input.sessionId, input.boundSessionIds);
    }
    catch (error) {
        if (error instanceof OperationAbortedError || input.signal?.aborted === true)
            throw error;
        return false;
    }
}
