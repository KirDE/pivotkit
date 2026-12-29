import { defineOperation } from "./definition.js";
import { object } from "./schemas.js";

export const LIST_SOURCES = defineOperation({
    name: "list_sources",
    title: "List data sources",
    description: "Lists the data sources you may use: their ids, titles and whether a link or a schedule works for them. Call it first; then describe_source on the one the user means. A source that lists params needs its required ones in every call that names it.",
    cli: null,
    http: { method: "GET", path: "/sources" },
    needs: ["sources"],
    annotations: { readOnly: true, idempotent: true, writesFile: false },
    input: object({}),
    output: object(
        {
            sources: {
                type: "array",
                items: {
                    type: "object",
                    required: ["id", "title", "kind", "link", "schedulable"],
                    properties: {
                        id: { type: "string" },
                        title: { type: "string" },
                        description: { type: "string" },
                        kind: { enum: ["source", "file"] },
                        link: { type: "boolean" },
                        linkParams: { type: "array", items: { type: "string" }, description: "The params a link (create_link) may carry, in the page's query string. create_link takes only these names for this source." },
                        schedulable: { type: "boolean" },
                        params: {
                            type: "array",
                            description: "The values the source takes: pass them as params with its id.",
                            items: { type: "object", required: ["name", "type", "required"], properties: { name: { type: "string" }, type: { type: "string" }, required: { type: "boolean" }, title: { type: "string" }, description: { type: "string" }, example: { type: ["string", "number", "boolean"] }, enum: { type: "array", items: { type: ["string", "number"] } }, pattern: { type: "string" }, format: { type: "string" }, minLength: { type: "integer" }, maxLength: { type: "integer" }, minimum: { type: "number" }, maximum: { type: "number" } } }
                        }
                    }
                }
            }
        },
        ["sources"]
    ),
    run: async (_input, env) => ({ result: { sources: env.sources ? await env.sources() : [] } })
});
