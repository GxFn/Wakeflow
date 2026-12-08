import { signalOptions } from "../../foundation/node/abort-signal.js";
import { HOST_HOOK_RECORDS_MAXIMUM, readHostHookObservations, } from "../../kernel/hook-observations.js";
import { clearChainBackTo, createClearedSessionLinkBuilder } from "./cleared-session-link.js";
export async function readClearedChainBack(root, hostId, from, to, signal) {
    const links = createClearedSessionLinkBuilder(HOST_HOOK_RECORDS_MAXIMUM);
    for (const event of ["session-start", "session-end"]) {
        const read = await readHostHookObservations(root, hostId, { event, limit: HOST_HOOK_RECORDS_MAXIMUM }, signalOptions(signal));
        if (!read.complete || read.unreadable > 0)
            return Object.freeze({ kind: "unknown" });
        for (const record of read.records)
            links.add(record);
    }
    const sessions = from === to ? [from] : clearChainBackTo(links.build().predecessorOf, from, to);
    return sessions === null
        ? Object.freeze({ kind: "off-chain" })
        : Object.freeze({ kind: "chain", sessions: Object.freeze([...sessions]) });
}
