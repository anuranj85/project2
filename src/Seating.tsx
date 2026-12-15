import { useState, useEffect } from "react";
import {
  Shuffle,
  Save as SaveIcon,
  Send,
  EyeOff,
  FileDown,
  Users,
  Plus,
} from "lucide-react";
import {
  type Data,
  type Save,
  type Exam,
  type Mode,
  type Plan,
  type Seat,
  type Student,
  type Room,
  allocate,
  records,
  byId,
  has,
  year,
  spot,
  conflicts,
  position,
  modes,
  sum,
  toggle,
  labelRoom,
  title,
} from "./model";
import { Note, Modal } from "./ui";
type Props = {
  d: Data;
  save: Save;
  exam: string;
  setExam: (s: string) => void;
  choose: (id: string, p: string) => void;
};
export function ExamPicker({
  d,
  e,
  setExam,
}: {
  d: Data;
  e?: Exam;
  setExam: (s: string) => void;
}) {
  return e ? (
    <label>
      Examination
      <select value={e.id} onChange={(ev) => setExam(ev.target.value)}>
        {d.exams.map((x) => (
          <option key={x.id} value={x.id}>
            {title(x)} · {x.status}
          </option>
        ))}
      </select>
    </label>
  ) : (
    <div className="panel empty">
      <h3>No examinations yet</h3>
      <a href="#admin/exams" className="primary">
        <Plus />
        Manage exams
      </a>
    </div>
  );
}
export default function Seating(props: Props) {
  const { d, exam, setExam } = props,
    e =
      d.exams.find((x) => x.id === exam) ||
      d.exams.find((x) => x.status === "Draft") ||
      d.exams[0];
  return e ? (
    <Editor {...props} e={e} key={e.id + "-" + d.revision} />
  ) : (
    <ExamPicker d={d} setExam={setExam} />
  );
}
function Editor({ e, d, setExam, choose, save }: Props & { e: Exam }) {
  const { students, rooms, departments } = records(d, e),
    locked = e.status !== "Draft";
  const eligible = students.filter(
    (s) =>
      e.departments.includes(s.department_id) &&
      e.semester.includes(s.semester),
  );
  const [plan, setPlan] = useState<Plan>({
    students:
      !locked && !e.students.length ? eligible.map((s) => s.id) : e.students,
    rooms: e.rooms,
    seats: e.seats,
    mode: e.mode,
  });
  const [editing, setEditing] = useState(!locked && !e.rooms.length),
    [dirty, setDirty] = useState(false);
  const [dept, setDept] = useState(""),
    [sem, setSem] = useState(""),
    [q, setQ] = useState(""),
    [query, setQuery] = useState(""),
    [room, setRoom] = useState(""),
    [target, setTarget] = useState<Seat | null>(null);
  const S = byId(students),
    D = byId(departments),
    selected = new Set(plan.students),
    chosen = students.filter((s) => selected.has(s.id)),
    halls = rooms.filter((r) => plan.rooms.includes(r.id)),
    capacity = sum(halls);
  const taken = new Map(plan.seats.map((s) => [spot(s), s])),
    assigned = new Map(plan.seats.map((s) => [s.student_id, s])),
    waiting = chosen.filter((s) => !assigned.has(s.id));
  const dup =
    taken.size !== plan.seats.length || assigned.size !== plan.seats.length;
  const clashes = conflicts(plan.seats, students),
    bad = new Set(
      clashes.flatMap((s) => [
        spot(s),
        spot({ ...s, seat_position: s.seat_position + 1 }),
      ]),
    );
  const current = halls.find((r) => r.id === room) || halls[0];
  const matches = (s: Student, q: string) =>
    has(s.full_name + " " + s.register_number, q);
  const filtered = eligible.filter(
    (s) =>
      (!dept || dept === s.department_id) &&
      (!sem || s.semester === +sem) &&
      matches(s, q),
  );
  const ready = !!chosen.length && !!halls.length;
  function update(change: Partial<Plan>) {
    const next = { ...plan, ...change },
      ids = new Set(next.students);
    next.seats = next.seats.filter(
      (s) => ids.has(s.student_id) && next.rooms.includes(s.classroom_id),
    );
    setDirty(true);
    setPlan(next);
  }
  function changeSeats(id: string) {
    if (!target) return;
    const prev = assigned.get(id),
      seats = plan.seats.filter(
        (s) => s.student_id !== id && spot(s) !== spot(target),
      );
    if (id)
      seats.push({ ...target, student_id: id, allocation_type: "Manual" });
    if (prev && target.student_id && prev.student_id !== target.student_id)
      seats.push({
        ...prev,
        student_id: target.student_id,
        allocation_type: "Manual",
      });
    update({ seats });
    setTarget(null);
    setQuery("");
  }
  function generate() {
    if (
      plan.seats.length &&
      !confirm("Replace the current preview with a new arrangement?")
    )
      return;
    update({ seats: allocate(chosen, halls, plan.mode) });
    setEditing(false);
  }
  const missing = waiting.length;
  useEffect(() => {
    if (!dirty) return;
    function leave(ev: BeforeUnloadEvent) {
      ev.preventDefault();
      ev.returnValue = true;
    }
    function guard(ev: MouseEvent) {
      if (!(ev.target instanceof Element)) return;
      const control = ev.target.closest(
        "aside a,aside button,.pagehead button,a[href]",
      );
      if (!control || control.matches(".mobile")) return;
      if (!confirm("Leave the seating editor and discard unsaved changes?")) {
        ev.preventDefault();
        ev.stopPropagation();
      }
    }
    window.addEventListener("beforeunload", leave);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("click", guard, true);
    };
  }, [dirty]);
  return (
    <div className="stack">
      <ExamPicker
        d={d}
        e={e}
        setExam={(id) => {
          if (!dirty || confirm("Discard unsaved changes?")) setExam(id);
        }}
      />
      <div className="between">
        <div className="row">
          <span className={"badge " + e.status}>{e.status}</span>
          <b>{modes[plan.mode]}</b>
          {dirty && <small>Unsaved changes</small>}
        </div>
        <div className="row">
          {!locked && (
            <button className="outline" onClick={() => setEditing(!editing)}>
              <Users />
              {editing ? "Hide selection" : "Edit selection"}
            </button>
          )}
          <button
            className="outline"
            disabled={dirty}
            onClick={() => choose(e.id, "reports")}
          >
            <FileDown />
            Reports
          </button>
          {e.status === "Published" && (
            <button
              className="outline"
              onClick={() => {
                if (
                  confirm(
                    "Hide the entire plan from students and return it to draft?",
                  )
                )
                  save("unpublish", { id: e.id }, "Plan unpublished");
              }}
            >
              <EyeOff />
              Unpublish
            </button>
          )}
        </div>
      </div>
      {editing && (
        <div className="panel stack">
          <div className="between">
            <h3>Students attending</h3>
            <b>
              {chosen.length} of {eligible.length} selected
            </b>
          </div>
          <div className="row filters">
            <input
              aria-label="Search eligible students"
              type="search"
              placeholder="Name or number"
              value={q}
              onChange={(ev) => setQ(ev.target.value)}
            />
            <select
              aria-label="Department"
              value={dept}
              onChange={(ev) => setDept(ev.target.value)}
            >
              <option value="">All departments</option>
              {departments
                .filter((a) => e.departments.includes(a.id))
                .map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.department_name}
                  </option>
                ))}
            </select>
            <select
              aria-label="Semester"
              value={sem}
              onChange={(ev) => setSem(ev.target.value)}
            >
              <option value="">All semesters</option>
              {e.semester.map((n) => (
                <option value={n} key={n}>
                  Year {year(n)} · Sem {n}
                </option>
              ))}
            </select>
          </div>
          <div className="between">
            <button
              className="link"
              onClick={() =>
                update({
                  students: [
                    ...new Set([
                      ...plan.students,
                      ...filtered.map((s) => s.id),
                    ]),
                  ],
                })
              }
            >
              Select all {filtered.length} shown
            </button>
            <button
              className="link"
              onClick={() => {
                const ids = new Set(filtered.map((s) => s.id));
                update({
                  students: plan.students.filter((id) => !ids.has(id)),
                });
              }}
            >
              Clear shown
            </button>
          </div>
          <div className="checklist">
            {filtered.map((s) => (
              <label key={s.id}>
                <input
                  type="checkbox"
                  checked={selected.has(s.id)}
                  onChange={() =>
                    update({ students: toggle(plan.students, s.id) })
                  }
                />
                <span>
                  {s.full_name}
                  <small>
                    {s.register_number} ·{" "}
                    {D.get(s.department_id)?.department_code} · S{s.semester}
                  </small>
                </span>
              </label>
            ))}
            {!filtered.length && (
              <p>No students match this exam and the current filters.</p>
            )}
          </div>
          <h3>Available classrooms</h3>
          <div className="checks">
            {rooms
              .filter((r) => r.status)
              .map((r) => (
                <label key={r.id}>
                  <input
                    type="checkbox"
                    checked={plan.rooms.includes(r.id)}
                    onChange={() => update({ rooms: toggle(plan.rooms, r.id) })}
                  />
                  {labelRoom(r)} · {r.total_capacity} seats
                </label>
              ))}
          </div>
          {!rooms.some((r) => r.status) && (
            <a className="link" href="#admin/rooms">
              Add an available classroom
            </a>
          )}
          <label>
            Allocation method
            <select
              value={plan.mode}
              onChange={(ev) => update({ mode: ev.target.value as Mode })}
            >
              <option value="Separated">Department separation</option>
              <option value="Random">Standard random</option>
              <option value="Manual">Manual</option>
            </select>
          </label>
          <p>
            {plan.mode === "Separated"
              ? "Randomize students while minimizing adjacent seats from the same department on each bench."
              : plan.mode === "Random"
                ? "Shuffle students across the selected rooms without department restrictions."
                : "Start with empty benches, then choose a seat to assign a student."}
          </p>
        </div>
      )}
      <div className="planstats">
        {[
          ["Selected", chosen.length],
          ["Capacity", capacity],
          ["Allocated", plan.seats.length],
          ["Empty seats", capacity - plan.seats.length],
          ["Unallocated", missing],
        ].map(([label, count]) => (
          <div key={label}>
            <small>{label}</small>
            <b>{count}</b>
          </div>
        ))}
      </div>
      {chosen.length > capacity && (
        <Note warning>
          Add space for {chosen.length - capacity} more students. A draft can be
          saved with unallocated students.
        </Note>
      )}
      {dup && (
        <Note warning>
          Duplicate allocations detected. Regenerate before saving.
        </Note>
      )}
      {!!clashes.length && (
        <Note warning>
          {clashes.length} adjacent pair(s) share a department. Review
          highlighted seats or try adding benches.
        </Note>
      )}
      {!locked && (
        <div className="row">
          <button className="primary" disabled={!ready} onClick={generate}>
            <Shuffle />
            {plan.mode === "Manual"
              ? "Start manual plan"
              : plan.seats.length
                ? "Regenerate seats"
                : "Generate seating"}
          </button>
          <button
            className="outline"
            disabled={!dirty || dup}
            onClick={() => save("plan", { ...plan, id: e.id }, "Draft saved")}
          >
            <SaveIcon />
            Save draft
          </button>
          <button
            className="outline"
            disabled={dirty || !e.seats.length || !!missing || dup}
            onClick={() => {
              if (
                confirm(
                  "Publish the saved plan for " +
                    e.exam_name +
                    "? Students will be able to find their seats.",
                )
              )
                save("publish", { id: e.id }, "Seating published");
            }}
          >
            <Send />
            Publish
          </button>
        </div>
      )}
      {!!missing && (
        <details className="panel">
          <summary>Unallocated students ({missing})</summary>
          <div className="checklist">
            {waiting.map((s) => (
              <div key={s.id}>
                {s.full_name} · {s.register_number}
              </div>
            ))}
          </div>
        </details>
      )}
      {current && (
        <div className="panel stack">
          <div className="between">
            <h2>Seating preview</h2>
            <small>
              {plan.seats.filter((s) => s.classroom_id === current.id).length} /{" "}
              {current.total_capacity} occupied
            </small>
          </div>
          <label>
            Classroom
            <select
              value={current.id}
              onChange={(ev) => setRoom(ev.target.value)}
            >
              {halls.map((r) => (
                <option key={r.id} value={r.id}>
                  {labelRoom(r)}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            {departments.map((a) => {
              const n = plan.seats.filter(
                (s) =>
                  s.classroom_id === current.id &&
                  S.get(s.student_id)?.department_id === a.id,
              ).length;
              return n ? (
                <span className="badge" key={a.id}>
                  {a.department_code} · {n}
                </span>
              ) : null;
            })}
          </div>
          {!locked && (
            <p>
              Choose any seat to assign, move, swap or remove a student. Save
              the draft before publishing.
            </p>
          )}
          <div className="scroll">
            <div
              className="benchgrid"
              style={{
                gridTemplateColumns:
                  "78px repeat(" +
                  current.seats_per_bench +
                  ",minmax(150px,1fr))",
              }}
            >
              <strong>Bench</strong>
              {Array.from({ length: current.seats_per_bench }, (_, i) => (
                <strong key={i}>
                  {position(i + 1, current.seats_per_bench)}
                </strong>
              ))}
              {Array.from({ length: current.number_of_benches }, (_, b) => [
                <b key={"b" + b}>{b + 1}</b>,
                ...Array.from({ length: current.seats_per_bench }, (_, i) => {
                  const seat: Seat = {
                    student_id: "",
                    classroom_id: current.id,
                    bench_number: b + 1,
                    seat_position: i + 1,
                    allocation_type: "Manual",
                  };
                  const key = spot(seat),
                    s = taken.get(key),
                    person = s && S.get(s.student_id);
                  return (
                    <button
                      key={key}
                      disabled={locked}
                      className={
                        "seat " +
                        (person ? "occupied " : "") +
                        (bad.has(key) ? "conflict" : "")
                      }
                      onClick={() => {
                        setTarget(s || seat);
                        setQuery("");
                      }}
                    >
                      {person ? (
                        <>
                          {person.full_name}
                          <small>
                            {person.register_number} ·{" "}
                            {D.get(person.department_id)?.department_code}
                          </small>
                        </>
                      ) : (
                        "Available"
                      )}
                    </button>
                  );
                }),
              ])}
            </div>
          </div>
        </div>
      )}
      {target && current && (
        <Modal
          title={
            "Bench " +
            target.bench_number +
            " · " +
            position(target.seat_position, current.seats_per_bench)
          }
          close={() => setTarget(null)}
        >
          <div className="stack">
            {target.student_id && (
              <div className="between">
                <b>{S.get(target.student_id)?.full_name}</b>
                <button className="link danger" onClick={() => changeSeats("")}>
                  Remove student
                </button>
              </div>
            )}
            <label>
              Find a selected student
              <input
                autoFocus
                type="search"
                value={query}
                onChange={(ev) => setQuery(ev.target.value)}
                placeholder="Name or register number"
              />
            </label>
            <div className="checklist single">
              {chosen
                .filter((s) => s.id !== target.student_id && matches(s, query))
                .sort(
                  (a, b) =>
                    Number(assigned.has(a.id)) - Number(assigned.has(b.id)),
                )
                .map((s) => {
                  const prev = assigned.get(s.id);
                  return (
                    <button
                      key={s.id}
                      className="match"
                      onClick={() => changeSeats(s.id)}
                    >
                      {s.full_name} · {s.register_number}
                      <small>
                        {prev
                          ? (target.student_id ? "Swap" : "Move") +
                            " from room " +
                            halls.find((h) => h.id === prev.classroom_id)
                              ?.room_number +
                            ", bench " +
                            prev.bench_number +
                            ", seat " +
                            prev.seat_position
                          : target.student_id
                            ? "Replace current student"
                            : "Assign here"}
                      </small>
                    </button>
                  );
                })}
              {!chosen.some(
                (s) => s.id !== target.student_id && matches(s, query),
              ) && <p>No matching students in the selection.</p>}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
