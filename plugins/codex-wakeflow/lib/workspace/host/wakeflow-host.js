import { WAKEFLOW_HOST_IDS, } from "../../contracts/vocabulary/wakeflow-host-id.js";
import { fail } from "../../kernel/error.js";
function configuredTransportValue(hosts, hostId) {
    if (typeof hosts !== "object" || hosts === null)
        return undefined;
    const entry = hosts[hostId];
    if (typeof entry !== "object" || entry === null)
        return undefined;
    const value = entry.windowTransport;
    return typeof value === "string" ? value : undefined;
}
/**
 * 这个工作区对这个宿主的看法：配置选的传输键，未声明时是宿主的缺省键。键不在宿主的传输表里是合同违背
 * （配置 Schema 已限定枚举，宿主的表与它一致）。
 */
export function resolveWakeflowHostView(host, model) {
    const transportKey = configuredTransportValue(model.hosts, host.hostId) ?? host.defaultTransport;
    const transport = Object.hasOwn(host.transports, transportKey)
        ? host.transports[transportKey]
        : undefined;
    if (transport === undefined) {
        fail("unexpected", "host-transport", `$config.hosts.${host.hostId}.windowTransport`);
    }
    return Object.freeze({
        hostId: host.hostId,
        identityProfile: host.identityProfile,
        transportKey,
        transport,
        resourceProfile: transport.resourceProfile,
    });
}
/** 本宿主与每个对端宿主的看法；`all` 里本宿主在首位，其后按组合根给出的对端顺序。 */
export function resolveWakeflowHostViews(runtime, model) {
    const current = resolveWakeflowHostView(runtime.current, model);
    return Object.freeze({
        current,
        all: Object.freeze([
            current,
            ...runtime.peers.map((peer) => resolveWakeflowHostView(peer, model)),
        ]),
    });
}
/** 按 `WAKEFLOW_HOST_IDS` 的固定次序排列（维护的宿主 profile 集合与它的阻塞清单按这个次序）。 */
export function byHostIdOrder(views) {
    return Object.freeze([...views].sort((left, right) => WAKEFLOW_HOST_IDS.indexOf(left.hostId) - WAKEFLOW_HOST_IDS.indexOf(right.hostId)));
}
