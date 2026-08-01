import { join } from "node:path";
import ajvModule from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";
import { readJsonFile } from "./json.ts";
import { PATHS } from "./paths.ts";

// ajv and ajv-formats ship CommonJS; unwrap the interop default so this works
// the same whether the loader hands back the namespace or the export itself.
type Unwrappable<T> = T & { default?: T };
const Ajv2020 = (ajvModule as Unwrappable<typeof ajvModule>).default ?? ajvModule;
const addFormats =
  (addFormatsModule as Unwrappable<typeof addFormatsModule>).default ?? addFormatsModule;

export type SchemaName = "institution-v1" | "country-pack-v1";

function createAjv(): InstanceType<typeof Ajv2020> {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  return ajv;
}

const ajv = createAjv();
const validators = new Map<SchemaName, ReturnType<typeof ajv.compile>>();

export function getValidator(name: SchemaName) {
  const cached = validators.get(name);
  if (cached) return cached;

  const schema = readJsonFile<object>(join(PATHS.schemas, `${name}.schema.json`));
  const validator = ajv.compile(schema);
  validators.set(name, validator);
  return validator;
}

/** Returns one readable message per schema violation, or an empty array. */
export function schemaErrors(name: SchemaName, value: unknown): string[] {
  const validator = getValidator(name);
  if (validator(value)) return [];
  return (validator.errors ?? []).map((error) => {
    const path = error.instancePath === "" ? "(root)" : error.instancePath;
    const allowed =
      error.params && "allowedValues" in error.params
        ? ` (allowed: ${JSON.stringify(error.params.allowedValues)})`
        : "";
    return `${path} ${error.message ?? "is invalid"}${allowed}`;
  });
}
