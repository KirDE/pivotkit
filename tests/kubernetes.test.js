// The Kubernetes example's YAML and resource headers. For the schema check after a change,
// run kubeconform as in docker/AGENTS.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAllDocuments } from "yaml";

test("each document of the Kubernetes example parses and names an apiVersion and a kind", () => {
    const file = "docker/kubernetes.example.yaml";
    const documents = parseAllDocuments(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
    assert.ok(documents.length, `${file} has no documents`);
    for (const [i, doc] of documents.entries()) {
        const where = `${file} document ${i + 1}`;
        assert.equal(doc.errors.length, 0, `${where}: ${doc.errors[0]?.message}`);
        const resource = doc.toJS();
        for (const key of ["apiVersion", "kind"]) {
            assert.match(resource?.[key], /\S/, `${where}: ${key} must be a non-empty string`);
        }
    }
});
