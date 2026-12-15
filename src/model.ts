export type Department = {
  id: string;
  department_name: string;
  department_code: string;
};
export type Student = {
  id: string;
  register_number: string;
  full_name: string;
  department_id: string;
  semester: number;
  academic_year: string;
  class_name: string;
  email?: string;
};
export type Room = {
  id: string;
  building_name: string;
  block_name: string;
  floor_number: string;
  room_number: string;
  number_of_benches: number;
  seats_per_bench: number;
  total_capacity: number;
  status: boolean;
};
export type Mode = "Manual" | "Random" | "Separated";
export type Seat = {
  student_id: string;
  classroom_id: string;
  bench_number: number;
  seat_position: number;
  allocation_type: Mode;
};
export type ExamInfo = {
  id: string;
  exam_name: string;
  exam_type: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  semester: number[];
  session: string;
  instructions: string;
  department_names?: string[];
};
export type Plan = {
  students: string[];
  rooms: string[];
  seats: Seat[];
  mode: Mode;
};
export type Exam = ExamInfo &
  Plan & {
    status: "Draft" | "Published" | "Completed";
    published_at?: string;
    departments: string[];
    academic_year: string;
    archiveRooms?: Room[];
    archiveStudents?: Student[];
    archiveDepartments?: Department[];
  };
export type Data = {
  college: string;
  revision: number;
  students: Student[];
  rooms: Room[];
  departments: Department[];
  exams: Exam[];
};
export type Save = (op: string, p: any, message?: string) => Promise<boolean>;
export const modes = {
  Separated: "Department separation",
  Random: "Standard random",
  Manual: "Manual",
};
export const year = (sem: number) => Math.ceil(sem / 2);
export const semesters = [1, 2, 3, 4, 5, 6];
export const date = (d: string) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const time = (t: string) => {
  const h = +t.slice(0, 2);
  return (h % 12 || 12) + t.slice(2, 5) + (h >= 12 ? " PM" : " AM");
};
export const timing = (e: ExamInfo) =>
  time(e.start_time) + " – " + time(e.end_time);
export const title = (e: ExamInfo) =>
  e.exam_name +
  " · " +
  date(e.exam_date) +
  " · " +
  e.session +
  " · " +
  time(e.start_time);
export const labelRoom = (r: Room) =>
  r.building_name +
  " / " +
  r.block_name +
  " / " +
  r.floor_number +
  " / Room " +
  r.room_number;
export const position = (n: number, max: number) =>
  max === 2 ? (n === 1 ? "Left" : "Right") : "Seat " + n;
export const sum = (r: Room[]) => r.reduce((a, b) => a + b.total_capacity, 0);
export const toggle = <T>(list: T[], item: T) =>
  list.includes(item) ? list.filter((i) => i !== item) : [...list, item];
export const byId = <T extends { id: string }>(list: T[]) =>
  new Map(list.map((i) => [i.id, i]));
export const records = (d: Data, e: Exam) => ({
  students: e.archiveStudents || d.students,
  departments: e.archiveDepartments || d.departments,
  rooms: e.archiveRooms || d.rooms,
});
export const has = (s: string, q: string) =>
  s.toLowerCase().includes(q.trim().toLowerCase());
export const spot = (s: Omit<Seat, "student_id" | "allocation_type">) =>
  [s.classroom_id, s.bench_number, s.seat_position].join(":");
export function shuffle<T>(list: T[]) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// Fill successive benches across rooms. Use gaps as physical separators when there is spare capacity.
export function allocate(
  students: Student[],
  rooms: Room[],
  mode: Mode,
): Seat[] {
  if (mode === "Manual") return [];
  const unique = [...byId(students).values()];
  const halls = shuffle([...byId(rooms).values()].filter((r) => r.status));
  const benches: { r: Room; b: number; count: number }[] = [];
  for (
    let b = 1;
    b <= Math.max(0, ...halls.map((r) => r.number_of_benches));
    b++
  )
    for (const r of halls)
      if (b <= r.number_of_benches) benches.push({ r, b, count: 0 });
  let left = unique.length;
  for (let i = 1; i <= 10 && left; i++)
    for (const row of benches)
      if (left && i <= row.r.seats_per_bench) {
        row.count++;
        left--;
      }
  const mixed = shuffle(unique).slice(left);
  const groups = new Map<string, Student[]>();
  for (const s of mixed) {
    if (!groups.has(s.department_id)) groups.set(s.department_id, []);
    groups.get(s.department_id)!.push(s);
  }
  const out: Seat[] = [];
  // Fill odd runs first to give the largest department more isolated seats. Prefer the largest remaining group that differs from its neighbour.
  const runs: { r: Room; b: number; start: number; length: number }[] = [];
  for (const { r, b, count } of benches) {
    if (!count) continue;
    const sections =
      mode === "Random" ? 1 : Math.min(count, 1 + r.seats_per_bench - count);
    let start = 1;
    for (let i = 0; i < sections; i++) {
      const length =
        Math.floor(count / sections) + (i < count % sections ? 1 : 0);
      runs.push({ r, b, start, length });
      start += length + 1;
    }
  }
  runs.sort((a, b) => (b.length % 2) - (a.length % 2) || b.length - a.length);
  for (const { r, b, start, length } of runs) {
    let last = "";
    for (let i = 0; i < length; i++) {
      let s: Student;
      if (mode === "Random") s = mixed.pop()!;
      else {
        const keys = shuffle([...groups.keys()]).sort(
          (a, b) => groups.get(b)!.length - groups.get(a)!.length,
        );
        const key = keys.find((k) => k !== last) || keys[0];
        const pool = groups.get(key)!;
        s = pool.pop()!;
        if (!pool.length) groups.delete(key);
        last = key;
      }
      out.push({
        classroom_id: r.id,
        bench_number: b,
        seat_position: start + i,
        student_id: s.id,
        allocation_type: mode,
      });
    }
  }
  return out;
}
export function conflicts(seats: Seat[], students: Student[]) {
  const occupied = new Map(seats.map((s) => [spot(s), s]));
  const map = byId(students);
  return seats.filter((s) => {
    const other = occupied.get(
      spot({ ...s, seat_position: s.seat_position + 1 }),
    );
    return (
      other &&
      map.get(s.student_id)?.department_id ===
        map.get(other.student_id)?.department_id
    );
  });
}
