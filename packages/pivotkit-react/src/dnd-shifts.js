/**
 * Where the chips of a zone stand while one of them is dragged over another of the same zone: each
 * takes the place of the position it will have after the drop, so the zone makes room where the chip
 * goes (a sortable list). The dragged chip's own place moves there too.
 * @param {ReadonlyArray<{ id: string, left: number, top: number }>} places  the zone's chips in order,
 *   where each stood when the drag started
 * @param {number} from  the dragged chip's index
 * @param {number | null} to  the index of the chip it is over; null over none of the zone's chips
 * @returns {Map<string, { x: number, y: number }>}  the shift of each chip that moves
 */
export function shiftsOf(places, from, to) {
    const shifts = new Map();
    if (to === null || to === from || !places[from] || !places[to]) {
        return shifts;
    }
    const order = places.map((_, i) => i);
    order.splice(to, 0, ...order.splice(from, 1));
    order.forEach((was, now) => {
        if (was !== now) {
            shifts.set(places[was].id, { x: places[now].left - places[was].left, y: places[now].top - places[was].top });
        }
    });
    return shifts;
}
