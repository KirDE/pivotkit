import { defineOperation } from "./definition.js";
import { object } from "./schemas.js";
import { VIEW_GUIDE } from "./view-guide.js";

export const GET_VIEW_GUIDE = defineOperation({
    name: "get_view_guide",
    title: "How to write a view",
    description: "The format of a view (the report's layout as JSON) in short: its keys, the aggregators, filter types and date groupings, and example views. Read it before writing a view.",
    cli: null,
    http: { method: "GET", path: "/views/guide" },
    needs: [],
    annotations: { readOnly: true, idempotent: true, writesFile: false },
    input: object({}),
    output: object({ text: { type: "string" }, catalog: { type: "object" }, examples: { type: "array", items: { type: "object" } } }, ["text", "catalog", "examples"]),
    run: async () => ({ result: { text: VIEW_GUIDE.text, catalog: VIEW_GUIDE.catalog, examples: VIEW_GUIDE.examples } })
});
