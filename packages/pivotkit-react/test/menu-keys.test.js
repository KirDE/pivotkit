// Arrow keys and type-ahead shared by a popover and a menu in levels.
import { test } from "node:test";
import assert from "node:assert/strict";
import { menuIndex, stepIndex, typeAheadIndex } from "../src/menu-keys.js";

test("the keys of a menu: arrows around the ends, Home and End; type-ahead moves on with one letter, stays with more", () => {
    assert.equal(stepIndex("ArrowDown", 2, 3), 0);
    assert.equal(stepIndex("ArrowUp", 0, 3), 2);
    assert.equal(stepIndex("ArrowUp", -1, 3), 2);
    assert.equal(stepIndex("Home", 2, 3), 0);
    assert.equal(stepIndex("End", 0, 3), 2);
    assert.equal(stepIndex("a", 0, 3), null);
    assert.equal(stepIndex("ArrowDown", -1, 0), null);
    const texts = ["Sort", "Sort by value", "Filter", "Show as", "Move to"];
    assert.equal(typeAheadIndex(texts, 0, "s"), 1);
    assert.equal(typeAheadIndex(texts, 1, "s"), 3);
    assert.equal(typeAheadIndex(texts, 3, "s"), 0);
    assert.equal(typeAheadIndex(texts, 3, "so"), 0);
    assert.equal(typeAheadIndex(texts, 1, "so"), 1);
    assert.equal(typeAheadIndex(texts, 0, "x"), null);
    assert.equal(typeAheadIndex(["Ändern", "Zeile"], -1, "ä", "de-DE"), 0);
    // the language decides: in Turkish "i" is the lower case of "İ", not of "I"
    const cities = ["Istanbul", "İzmir"];
    assert.equal(typeAheadIndex(cities, -1, "i", "tr"), 1);
    assert.equal(typeAheadIndex(cities, -1, "i", "en"), 0);
    assert.equal(typeAheadIndex(cities, -1, "ı", "tr"), 0);
});

test("an option's plain name takes precedence over its contents, a pause starts a new prefix", (t) => {
    t.mock.timers.enable({ apis: ["Date"] });
    const typed = { text: "", at: 0 };
    const items = [{ dataset: { pkText: "North" }, textContent: "1. North" }, { dataset: {}, textContent: "New" }];
    assert.equal(menuIndex("n", items, 0, typed, "en"), 1);
    t.mock.timers.tick(599);
    assert.equal(menuIndex("o", items, 1, typed, "en"), 0);
    t.mock.timers.tick(600);
    assert.equal(menuIndex("n", items, 0, typed, "en"), 1);
    // Repeating the initial letter cycles through the matches.
    assert.equal(menuIndex("n", items, 1, typed, "en"), 0);
    assert.equal(menuIndex(" ", items, 0, typed, "en"), null);
    // A dialog takes the arrow keys but leaves its letters alone.
    assert.equal(menuIndex("n", items, 0, null), null);
    assert.equal(menuIndex("ArrowUp", items, 0, null), 1);
});
