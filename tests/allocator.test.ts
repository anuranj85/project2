import test from "node:test";
import assert from "node:assert/strict";
import {
  allocate,
  conflicts,
  spot,
  type Room,
  type Student,
  year,
} from "../src/model.ts";
function roster(n: number, groups = 6): Student[] {
  return Array.from(
    { length: n },
    (_, i) =>
      ({
        id: String(i),
        department_id: String(i % groups),
        semester: 1 + (i % 6),
      }) as Student,
  );
}
function room(id: string, b: number, s: number, status = true): Room {
  return {
    id,
    number_of_benches: b,
    seats_per_bench: s,
    total_capacity: b * s,
    status,
  } as Room;
}
test("class sizes from empty through over capacity in both modes", () => {
  const rooms = [
    room("A", 15, 2),
    room("B", 11, 3),
    room("C", 3, 5),
    room("D", 30, 2, false),
  ];
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(year), [1, 1, 2, 2, 3, 3]);
  for (const mode of ["Random", "Separated"] as const)
    for (let n = 0; n <= 99; n++) {
      const people = roster(n);
      const arr = allocate(people, rooms, mode);
      assert.equal(arr.length, Math.min(n, 78));
      assert.equal(new Set(arr.map(spot)).size, arr.length);
      assert.equal(new Set(arr.map((a) => a.student_id)).size, arr.length);
      for (const a of arr) {
        const r = rooms.find((r) => r.id === a.classroom_id)!;
        assert.ok(
          r.status &&
            a.bench_number > 0 &&
            a.bench_number <= r.number_of_benches &&
            a.seat_position > 0 &&
            a.seat_position <= r.seats_per_bench,
        );
      }
      if (mode === "Separated") assert.equal(conflicts(arr, people).length, 0);
    }
});
test("duplicate inputs, spare gaps and unavoidable neighbours", () => {
  const people = roster(12, 1),
    r = room("X", 6, 2);
  assert.equal(conflicts(allocate(people, [r], "Separated"), people).length, 6);
  assert.equal(allocate([...people, ...people], [r, r], "Random").length, 12);
  assert.equal(
    conflicts(allocate(people, [room("X", 6, 3)], "Separated"), people).length,
    0,
  );
  assert.equal(allocate(people, [], "Random").length, 0);
  assert.equal(allocate(people, [r], "Manual").length, 0);
});
test("uneven two-department pairing", () => {
  const people = roster(41, 2),
    rooms = [room("A", 8, 2), room("B", 13, 2)];
  for (let n = 0; n < 100; n++)
    assert.equal(
      conflicts(allocate(people, rooms, "Separated"), people).length,
      0,
    );
});
