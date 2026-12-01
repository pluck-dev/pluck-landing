// Lets `node --test` import lib/*.ts files that use extensionless relative imports
// ("./format"), the way Next/TypeScript resolve them. Loaded with --import (package.json "test").
import { register } from "node:module";

register("./ts-resolve-hooks.mjs", import.meta.url);
