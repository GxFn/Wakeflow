import { WAKEFLOW_GIT_OBJECT_ID_SCHEMA } from "../../contracts/generated/foundation/git-object-id.generated.js";
import { JsonValueError, parseJsonValue } from "../data/json-value.js";
import { failWith, ModuleError } from "../error/module-error.js";
import { createRuntimeJsonSchemaValidator } from "../schema/runtime-json-schema.js";
export class GitObjectIdError extends ModuleError {
    static code = "wakeflow-git-object-id";
}
const validateWire = createRuntimeJsonSchemaValidator(WAKEFLOW_GIT_OBJECT_ID_SCHEMA);
const fail = failWith(GitObjectIdError);
/** 严格解析一个带算法标签的完整Git object ID。 */
export function parseGitObjectId(value, path = "$gitObjectId") {
    let json;
    try {
        json = parseJsonValue(value, path);
    }
    catch (error) {
        if (error instanceof JsonValueError)
            fail("input", error.path, error);
        throw error;
    }
    const validated = validateWire(json);
    if (!validated.ok)
        fail("schema", validated.path);
    return Object.freeze({
        algorithm: validated.value.algorithm,
        value: validated.value.value,
    });
}
