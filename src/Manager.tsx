import { useState, type FormEvent } from "react";
import {
  Pencil,
  Plus,
  Trash2,
  Upload,
  Download,
  Armchair,
  FileDown,
  Save as SaveIcon,
  Copy,
} from "lucide-react";
import {
  type Data,
  type Exam,
  type Save,
  byId,
  year,
  semesters,
  date,
  timing,
  has,
  toggle,
} from "./model";
import { Modal, Note, Wait } from "./ui";
import { message } from "./db";
type Props = {
  d: Data;
  page: string;
  save: Save;
  choose: (id: string, p: string) => void;
};
const fmt = (s: string) => s[0].toUpperCase() + s.slice(1);
const now = new Date(),
  start = now.getFullYear() - (now.getMonth() < 5 ? 1 : 0),
  academicYear = start + "-" + String(start + 1).slice(-2);
function Editor({
  record,
  kind,
  d,
  save,
  close,
}: {
  record: any;
  kind: string;
  d: Data;
  save: Save;
  close: () => void;
}) {
  const [dept, setDept] = useState<string[]>(
      record.departments ?? d.departments.map((a) => a.id),
    ),
    [sems, setSems] = useState<number[]>(
      record.semester instanceof Array ? record.semester : [1],
    ),
    [busy, setBusy] = useState(false);
  const [capacity, setCapacity] = useState([
    record.number_of_benches || 15,
    record.seats_per_bench || 2,
  ]);
  function field(
    name: string,
    label: string,
    type = "text",
    fallback = "",
    props: any = {},
  ) {
    return (
      <label>
        {label}
        <input
          name={name}
          type={type}
          defaultValue={record[name] ?? fallback}
          required
          maxLength={80}
          {...props}
        />
      </label>
    );
  }
  const academic = field(
    "academic_year",
    "Academic year",
    "text",
    academicYear,
    { minLength: 4, maxLength: 20 },
  );
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget),
      payload: any = { ...Object.fromEntries(form), id: record.id };
    if (kind === "exam") {
      payload.semester = sems;
      payload.departments = dept;
    }
    if (kind === "room") payload.status = form.has("status");
    setBusy(true);
    if (await save(kind, payload, fmt(kind) + " saved")) close();
    setBusy(false);
  }
  return (
    <Modal
      wide={kind !== "department"}
      title={
        (record.id ? "Edit " : "Add ") +
        (kind === "exam" ? "examination" : kind === "room" ? "classroom" : kind)
      }
      close={close}
    >
      <form onSubmit={submit} className="stack">
        {kind === "student" ? (
          <div className="cols">
            {field("register_number", "Register number", "text", "", {
              maxLength: 40,
              pattern: "[a-zA-Z0-9][a-zA-Z0-9.\\/_\\-]{0,39}",
              title:
                "Letters, digits, periods, slashes, underscores or hyphens",
            })}
            {field("full_name", "Full name", "text", "", { maxLength: 100 })}
            <label>
              Department
              <select
                name="department_id"
                defaultValue={record.department_id || ""}
                required
              >
                <option value="">Select department</option>
                {d.departments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.department_name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Year and semester
              <select name="semester" defaultValue={record.semester || 1}>
                {semesters.map((n) => (
                  <option value={n} key={n}>
                    Year {year(n)} · Semester {n}
                  </option>
                ))}
              </select>
            </label>
            {field("class_name", "Class or batch", "text", "", {
              maxLength: 60,
            })}
            {academic}
            {field("email", "Email (optional)", "email", "", {
              required: false,
              maxLength: 254,
            })}
          </div>
        ) : kind === "department" ? (
          <>
            {field("department_name", "Department name", "text", "", {
              minLength: 2,
            })}
            {field("department_code", "Department code", "text", "", {
              minLength: 2,
              maxLength: 16,
              pattern: "[A-Za-z0-9\\-]{2,16}",
            })}
          </>
        ) : kind === "room" ? (
          <>
            <div className="cols">
              {field("building_name", "Building")}
              {field("block_name", "Block", "text", "", { maxLength: 50 })}
              {field("floor_number", "Floor", "text", "", { maxLength: 30 })}
              {field("room_number", "Room number", "text", "", {
                maxLength: 30,
              })}
              {field("number_of_benches", "Benches", "number", "15", {
                min: 1,
                max: 300,
                onChange: (e: any) =>
                  setCapacity([+e.target.value, capacity[1]]),
              })}
              {field("seats_per_bench", "Seats per bench", "number", "2", {
                min: 1,
                max: 10,
                onChange: (e: any) =>
                  setCapacity([capacity[0], +e.target.value]),
              })}
            </div>
            <div className="between">
              <label className="row">
                <input
                  type="checkbox"
                  name="status"
                  defaultChecked={record.status ?? true}
                />
                Available for exams
              </label>
              <b>{capacity[0] * capacity[1]} seats</b>
            </div>
          </>
        ) : (
          <>
            {field("exam_name", "Examination name", "text", "", {
              minLength: 2,
              maxLength: 120,
            })}
            <div className="cols">
              {field("exam_type", "Exam type", "text", "Internal", {
                maxLength: 45,
              })}
              {field("session", "Session", "text", "Morning", {
                maxLength: 50,
              })}
              {field("exam_date", "Date", "date")}
              {academic}
              {field("start_time", "Start time", "time", "09:30")}
              {field("end_time", "End time", "time", "12:30")}
            </div>
            <fieldset>
              <legend>Years and semesters</legend>
              <div className="checks">
                {semesters.map((n) => (
                  <label key={n}>
                    <input
                      type="checkbox"
                      checked={sems.includes(n)}
                      onChange={() => setSems(toggle(sems, n).sort())}
                    />
                    Year {year(n)} · Sem {n}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Participating departments</legend>
              <div className="checks">
                {d.departments.map((a) => (
                  <label key={a.id}>
                    <input
                      type="checkbox"
                      checked={dept.includes(a.id)}
                      onChange={() => setDept(toggle(dept, a.id))}
                    />
                    {a.department_name}
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              Instructions for students (optional)
              <textarea
                maxLength={1500}
                name="instructions"
                defaultValue={record.instructions}
              />
            </label>
          </>
        )}
        <div className="actions">
          <button type="button" className="outline" onClick={close}>
            Cancel
          </button>
          <button
            disabled={
              busy || (kind === "exam" && (!dept.length || !sems.length))
            }
            className="primary"
          >
            {busy ? <Wait /> : <SaveIcon />}Save {kind}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function ImportStudents({
  d,
  save,
  close,
}: Pick<Props, "d" | "save"> & { close: () => void }) {
  const [rows, setRows] = useState<any[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function parse(file?: File) {
    setError("");
    setRows([]);
    if (!file) return;
    setBusy(true);
    try {
      const { parseStudents } = await import("./files");
      setRows(await parseStudents(file, d));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Import students" close={close}>
      <div className="stack">
        <p>
          Use the template headings and enter one row per student. Format
          register numbers as text to keep leading zeroes. Use semesters 1–6.
        </p>
        <div className="row">
          {d.departments.map((a) => (
            <small key={a.id}>
              {a.department_code} · {a.department_name}
            </small>
          ))}
        </div>
        <button
          className="outline"
          onClick={async () => {
            const f = await import("./files");
            f.template();
          }}
        >
          <Download />
          Download CSV template
        </button>
        <label>
          CSV or Excel (.xlsx) · Up to 5,000 students
          <input
            disabled={busy}
            type="file"
            accept=".csv,.xlsx"
            onChange={(e) => parse(e.target.files?.[0])}
          />
        </label>
        {error && <Note warning>{error}</Note>}
        {!!rows.length && (
          <Note>
            {rows.length} records validated. Existing records will be kept.
          </Note>
        )}
        <button
          className="primary"
          disabled={busy || !rows.length}
          onClick={async () => {
            setBusy(true);
            if (await save("import", rows, rows.length + " students imported"))
              close();
            setBusy(false);
          }}
        >
          {busy ? <Wait /> : <Upload />}Import students
        </button>
      </div>
    </Modal>
  );
}
export default function Manager({ d, page, save, choose }: Props) {
  const history = page === "history",
    kind = history ? "exam" : page.slice(0, -1);
  const [q, setQ] = useState(""),
    [department, setDepartment] = useState(""),
    [sem, setSem] = useState(""),
    [record, setRecord] = useState<any>(null),
    [imp, setImp] = useState(false),
    [idx, setIdx] = useState(0);
  const dept = byId(d.departments),
    stud = kind === "student";
  const source = stud
    ? d.students
    : kind === "room"
      ? d.rooms
      : kind === "department"
        ? d.departments
        : d.exams.filter((e) => history === (e.status === "Completed"));
  const rows = (source as any[]).filter(
    (a) =>
      has(
        [
          a.full_name,
          a.register_number,
          a.class_name,
          a.department_name,
          a.department_code,
          a.exam_name,
          a.session,
          a.exam_date,
          a.building_name,
          a.block_name,
          a.room_number,
          a.status,
          a.academic_year,
        ].join(" "),
        q,
      ) &&
      (!department || department === a.department_id) &&
      (!sem || Number(sem) === a.semester),
  );
  const start =
    Math.min(idx, Math.max(0, Math.floor((rows.length - 1) / 25))) * 25;
  const headers = stud
    ? ["Student", "Department", "Year / Sem", "Class", "Academic year"]
    : kind === "room"
      ? ["Room", "Location", "Benches × seats", "Capacity", "Status"]
      : kind === "department"
        ? ["Department", "Code", "Students"]
        : ["Examination", "Schedule", "Semesters", "Allocated", "Status"];
  const controls = (a: any) => (
    <>
      <button
        title="Edit"
        aria-label="Edit"
        className="icon"
        onClick={() => setRecord(a)}
      >
        <Pencil />
      </button>
      <button
        title="Delete"
        aria-label="Delete"
        className="icon danger"
        onClick={() => {
          if (
            confirm(
              "Delete " +
                (a.full_name ||
                  a.department_name ||
                  a.exam_name ||
                  "room " + a.room_number) +
                "? This action cannot be undone.",
            )
          )
            save("delete_" + kind, { id: a.id }, "Record deleted");
        }}
      >
        <Trash2 />
      </button>
    </>
  );
  function examActions(e: Exam) {
    return (
      <>
        {e.status === "Draft" && controls(e)}
        <button
          className="icon"
          title="View seating"
          aria-label="View seating"
          onClick={() => choose(e.id, "seating")}
        >
          <Armchair />
        </button>
        <button
          className="icon"
          title="Reports"
          aria-label="Reports"
          onClick={() => choose(e.id, "reports")}
        >
          <FileDown />
        </button>
        {history && (
          <button
            className="icon"
            title="Copy exam details"
            aria-label="Copy exam details"
            onClick={() =>
              setRecord({
                ...e,
                id: undefined,
                exam_date: "",
                departments: e.departments.filter((i) => dept.has(i)),
              })
            }
          >
            <Copy />
          </button>
        )}
        {e.status === "Published" && (
          <button
            className="link"
            onClick={() => {
              if (
                confirm(
                  "Archive this exam permanently? It will no longer be available to students and cannot be edited.",
                )
              )
                save("complete", { id: e.id }, "Exam archived");
            }}
          >
            Complete
          </button>
        )}
      </>
    );
  }
  return (
    <div className="stack">
      <div className="between">
        <div className="row filters">
          <input
            aria-label="Search records"
            type="search"
            placeholder={"Search " + (history ? "history" : page) + "…"}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIdx(0);
            }}
          />
          {stud && (
            <>
              <select
                aria-label="Filter by department"
                value={department}
                onChange={(e) => {
                  setDepartment(e.target.value);
                  setIdx(0);
                }}
              >
                <option value="">All departments</option>
                {d.departments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.department_name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by semester"
                value={sem}
                onChange={(e) => {
                  setSem(e.target.value);
                  setIdx(0);
                }}
              >
                <option value="">All semesters</option>
                {semesters.map((n) => (
                  <option value={n} key={n}>
                    Year {year(n)} · Sem {n}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
        <div className="row">
          {stud && (
            <button className="outline" onClick={() => setImp(true)}>
              <Upload />
              Import
            </button>
          )}
          {!history && (
            <button className="primary" onClick={() => setRecord({})}>
              <Plus />
              Add {kind === "room" ? "classroom" : kind}
            </button>
          )}
        </div>
      </div>
      <div className="panel tablepanel">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(start, start + 25).map((a) => (
                <tr key={a.id}>
                  {stud ? (
                    <>
                      <td>
                        <strong>{a.full_name}</strong>
                        <small>{a.register_number}</small>
                      </td>
                      <td>{dept.get(a.department_id)?.department_name}</td>
                      <td>
                        {year(a.semester)} / {a.semester}
                      </td>
                      <td>{a.class_name}</td>
                      <td>{a.academic_year}</td>
                    </>
                  ) : kind === "room" ? (
                    <>
                      <td>Room {a.room_number}</td>
                      <td>
                        {a.building_name}
                        <small>
                          {a.block_name} · Floor {a.floor_number}
                        </small>
                      </td>
                      <td>
                        {a.number_of_benches} × {a.seats_per_bench}
                      </td>
                      <td>{a.total_capacity}</td>
                      <td>{a.status ? "Active" : "Disabled"}</td>
                    </>
                  ) : kind === "department" ? (
                    <>
                      <td>{a.department_name}</td>
                      <td>{a.department_code}</td>
                      <td>
                        {
                          d.students.filter((s) => s.department_id === a.id)
                            .length
                        }
                      </td>
                    </>
                  ) : (
                    <>
                      <td>
                        <strong>{a.exam_name}</strong>
                        <small>
                          {a.exam_type} · {a.session}
                        </small>
                      </td>
                      <td>
                        {date(a.exam_date)}
                        <small>{timing(a)}</small>
                      </td>
                      <td>{a.semester.join(", ")}</td>
                      <td>
                        {a.seats.length} / {a.students.length}
                      </td>
                      <td>
                        <span className={"badge " + a.status}>{a.status}</span>
                      </td>
                    </>
                  )}
                  <td>
                    <div className="row tools">
                      {kind === "exam" ? examActions(a) : controls(a)}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <div className="empty">
            {q || department || sem
              ? "No matching records."
              : history
                ? "Completed exams will appear here."
                : "No " + page + " yet."}
          </div>
        )}
        <div className="between pagination">
          <small>
            {rows.length ? start + 1 : 0}–{Math.min(start + 25, rows.length)} of{" "}
            {rows.length}
          </small>
          {rows.length > 25 && (
            <div className="row">
              <button
                className="outline"
                disabled={!start}
                onClick={() => setIdx(start / 25 - 1)}
              >
                Previous
              </button>
              <button
                className="outline"
                disabled={start + 25 >= rows.length}
                onClick={() => setIdx(start / 25 + 1)}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
      {record && (
        <Editor
          record={record}
          kind={kind}
          d={d}
          save={save}
          close={() => setRecord(null)}
        />
      )}
      {imp && <ImportStudents d={d} save={save} close={() => setImp(false)} />}
    </div>
  );
}
