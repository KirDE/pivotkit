// Stable entry ids and the next focus after deleting a saved view.

/**
 * The ids of the Views menu's entries: by their group, their name and how often the name came
 * before in that group, so an entry keeps its id when one before it is deleted, and two entries of
 * one name are told apart.
 * @param {Array<{ scope: string, name: string }>} templates
 */
export function entryIds(templates) {
    const seen = new Map();
    return templates.map((t) => {
        const key = `${t.scope}:${t.name}`;
        const count = (seen.get(key) ?? 0) + 1;
        seen.set(key, count);
        return `entry:${key}:${count}`;
    });
}

/**
 * The entry the focus goes to once the entry at `place` of a group is deleted: the next one, else
 * the one before it; undefined when it was the only one.
 * @template T
 * @param {T[]} list
 * @param {number} place
 */
export const afterDelete = (list, place) => list[place + 1] ?? list[place - 1];
