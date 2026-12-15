import { useState } from "react";
import { FileDown } from "lucide-react";
import {
  type Data,
  type Exam,
  date,
  timing,
  byId,
  records,
  labelRoom,
  position,
  has,
} from "./model";
import { ExamPicker } from "./Seating";
import { Note, Wait } from "./ui";
import { message } from "./db";
const types = [
  "Complete seating plan",
  "Classroom list",
  "Department allocation",
  "Individual student",
  "Unallocated students",
  "Classroom capacity",
];
export default function Reports({
  d,
  exam,
  setExam,
}: {
  d: Data;
  exam: string;
  setExam: (s: string) => void;
}) {
  const e = d.exams.find((x) => x.id === exam) || d.exams[0];
  return (
    <div className="stack">
      <ExamPicker d={d} e={e} setExam={setExam} />
      {e && <Body key={e.id} d={d} e={e} />}
    </div>
  );
}
function Body({ e, d }: { d: Data; e: Exam }) {
  const [kind, setKind] = useState(0),
    [filter, setFilter] = useState(""),
    [pending, setPending] = useState(""),
    [error, setError] = useState(""),
    [q, setQ] = useState("");
  const all = records(d, e),
    students = byId(all.students),
    rooms = byId(all.rooms),
    depts = byId(all.departments),
    allocated = new Map(e.seats.map((s) => [s.student_id, s]));
  const roster = e.students.map((id) => students.get(id)!).filter(Boolean);
  const selectedRooms = all.rooms.filter((r) => e.rooms.includes(r.id));
  const choices =
    kind === 1
      ? selectedRooms.map((r) => [r.id, labelRoom(r)])
      : kind === 2
        ? all.departments
            .filter((a) => e.departments.includes(a.id))
            .map((a) => [a.id, a.department_name])
        : kind === 3
          ? roster
              .filter((s) => has(s.full_name + " " + s.register_number, q))
              .map((s) => [s.id, s.full_name + " · " + s.register_number])
          : [];
  const chosen = filter || choices[0]?.[0];
  const rows =
    kind === 5
      ? [
          [
            "Building",
            "Block",
            "Floor",
            "Room",
            "Benches",
            "Per bench",
            "Capacity",
            "Taken",
            "Free",
          ],
          ...selectedRooms.map((r) => {
            const count = e.seats.filter((s) => s.classroom_id === r.id).length;
            return [
              r.building_name,
              r.block_name,
              r.floor_number,
              r.room_number,
              r.number_of_benches,
              r.seats_per_bench,
              r.total_capacity,
              count,
              r.total_capacity - count,
            ].map(String);
          }),
        ]
      : [
          [
            "Register no.",
            "Student",
            "Department",
            "Sem",
            "Class",
            "Building",
            "Block",
            "Floor",
            "Room",
            "Bench",
            "Seat",
          ],
          ...roster
            .filter((s) =>
              kind === 1
                ? chosen && allocated.get(s.id)?.classroom_id === chosen
                : kind === 2
                  ? s.department_id === chosen
                  : kind === 3
                    ? s.id === chosen
                    : kind === 4
                      ? !allocated.has(s.id)
                      : allocated.has(s.id),
            )
            .map((s) => {
              const a = allocated.get(s.id),
                r = a && rooms.get(a.classroom_id);
              return [
                s.register_number,
                s.full_name,
                depts.get(s.department_id)!.department_name,
                String(s.semester),
                s.class_name,
                r?.building_name || "",
                r?.block_name || "",
                r?.floor_number || "",
                r?.room_number || "Unallocated",
                a ? String(a.bench_number) : "",
                a && r ? position(a.seat_position, r.seats_per_bench) : "",
              ];
            })
            .sort((a, b) =>
              [5, 6, 7, 8, 9, 10].reduce(
                (n, i) =>
                  n || a[i].localeCompare(b[i], "en", { numeric: true }),
                0,
              ),
            ),
        ];
  async function download(type: string) {
    setPending(type);
    setError("");
    try {
      const { exportReport } = await import("./files");
      await exportReport(
        type,
        rows,
        (d.college || "ExamSeat") + "  /  " + e.exam_name,
        date(e.exam_date) +
          "  |  " +
          e.session +
          "  |  " +
          timing(e) +
          "  |  " +
          e.status,
        types[kind],
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setPending("");
    }
  }
  return (
    <>
      <div className="panel stack">
        <div className="cols">
          <label>
            Report type
            <select
              value={kind}
              onChange={(ev) => {
                setKind(+ev.target.value);
                setFilter("");
                setQ("");
              }}
            >
              {types.map((t, i) => (
                <option value={i} key={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          {kind === 3 && (
            <label>
              Find student
              <input
                type="search"
                value={q}
                onChange={(ev) => {
                  setQ(ev.target.value);
                  setFilter("");
                }}
              />
            </label>
          )}
          {[1, 2, 3].includes(kind) && (
            <label>
              {["", "Room", "Department", "Student"][kind]}
              <select
                value={chosen || ""}
                onChange={(ev) => setFilter(ev.target.value)}
              >
                {!choices.length && <option value="">No matches</option>}
                {choices.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="between">
          <b>
            {rows.length - 1} records · {e.status}
          </b>
          <div className="row">
            {["PDF", "Excel", "CSV"].map((t) => (
              <button
                className="outline"
                disabled={!!pending || rows.length < 2}
                key={t}
                onClick={() => download(t)}
              >
                {pending === t ? <Wait /> : <FileDown />}
                {t}
              </button>
            ))}
          </div>
        </div>
        {error && <Note warning>{error}</Note>}
      </div>
      <section className="panel tablepanel">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {rows[0].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1, 101).map((r, i) => (
                <tr key={i}>
                  {r.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 1 && (
          <p className="empty">
            No records in this report. Check the saved plan and your selection.
          </p>
        )}
        {rows.length > 101 && (
          <p className="pagination">
            Showing the first 100 rows. Downloads include all records.
          </p>
        )}
      </section>
    </>
  );
}
