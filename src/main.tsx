import { lazy, Suspense, useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarDays,
  MapPin,
  CircleHelp,
  Clock3,
  IdCard,
  BellOff,
  UserRound,
  Search,
  X,
  Menu,
  GraduationCap,
  BookOpenCheck,
  Printer,
  RefreshCw,
  CheckCircle2,
  LockKeyhole,
} from "lucide-react";
import {
  type ExamInfo,
  type Room,
  type Student,
  type Seat,
  title,
  position,
  year,
} from "./model";
import { rpc, message } from "./db";
import { Logo, Modal, Wait, Note, ExamLine } from "./ui";
import "./style.css";
const Admin = lazy(() => import("./Admin"));
type Portal = { college: string; exams: ExamInfo[] };
type Candidate = Student & { pick: string; department_name: string };
type Result = Partial<Candidate & Seat & Room> & {
  matches?: Candidate[];
  slow?: boolean;
};
function StudentPortal({ page }: { page: string }) {
  const [data, setData] = useState<Portal>({ college: "", exams: [] });
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [exam, setExam] = useState(""),
    [term, setTerm] = useState(""),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<Result | null>(null);
  const [help, setHelp] = useState(page === "help"),
    [menu, setMenu] = useState(false),
    [hint, setHint] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const selected = data.exams.find((e) => e.id === exam);
  async function refresh() {
    setError("");
    setLoading(true);
    try {
      const next = await rpc<Portal>("portal");
      setData(next);
      setExam((old) =>
        next.exams.some((e) => e.id === old)
          ? old
          : next.exams.length === 1
            ? next.exams[0].id
            : "",
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
    const reload = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", reload);
    return () => document.removeEventListener("visibilitychange", reload);
  }, []);
  useEffect(() => {
    setMenu(false);
    setResult(null);
    setHint("");
    window.scrollTo(0, 0);
  }, [page]);
  async function search(pick?: string) {
    setHint("");
    if (error) {
      await refresh();
      return;
    }
    if (!exam) {
      setHint(
        data.exams.length
          ? "Choose your examination first."
          : "No seating plans have been published yet. Please check again later.",
      );
      return;
    }
    if (!term.trim()) {
      setHint("Enter your register number or full name.");
      input.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const res = await rpc<Result>("lookup", {
        exam,
        term: term.trim(),
        pick: pick || null,
      });
      if (res.slow)
        setHint("Too many searches. Please wait a minute and try again.");
      else if (!res.matches && !res.full_name) {
        setResult(null);
        setHint(
          "No seat found. Check the exam and enter your exact register number or full name.",
        );
      } else setResult(res);
    } catch (e) {
      setHint(message(e));
    } finally {
      setBusy(false);
    }
  }
  function openHelp() {
    setMenu(false);
    setHelp(true);
  }
  return (
    <div className="public">
      <header>
        <div className="wrap navbar">
          <Logo college={data.college} />
          <nav className={menu ? "open" : ""}>
            <a
              href="#home"
              onClick={() => setMenu(false)}
              className={page !== "exams" ? "active" : ""}
            >
              Find my seat
            </a>
            <a
              href="#exams"
              onClick={() => setMenu(false)}
              className={page === "exams" ? "active" : ""}
            >
              Examinations
            </a>
            <button className="navhelp" onClick={openHelp}>
              <CircleHelp />
              Help
            </button>
          </nav>
          <a href="#admin" className="outline adminlink">
            <LockKeyhole />
            Admin login
          </a>
          <button
            className="icon mobile"
            aria-label="Toggle menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      {page === "exams" ? (
        <main className="schedule wrap">
          <div className="between">
            <h1>Examinations</h1>
            <button onClick={refresh} className="outline" disabled={loading}>
              {loading ? <Wait /> : <RefreshCw />}Refresh
            </button>
          </div>
          {error ? (
            <Note warning>{error}</Note>
          ) : !loading && !data.exams.length ? (
            <div className="empty">
              <CalendarDays />
              <h2>No published exams yet</h2>
              <p>
                Exams appear here when the college publishes a seating plan.
              </p>
            </div>
          ) : (
            data.exams.map((e) => (
              <article className="scheduleItem panel" key={e.id}>
                <div>
                  <ExamLine e={e} />
                  <p>
                    {e.exam_type} · Semesters {e.semester.join(", ")}
                  </p>
                  <small>{e.department_names?.join(" · ")}</small>
                </div>
                <button
                  className="primary"
                  onClick={() => {
                    setExam(e.id);
                    location.hash = "home";
                  }}
                >
                  <Search />
                  Find my seat
                </button>
              </article>
            ))
          )}
        </main>
      ) : (
        <>
          <main className="hero">
            <div className="wrap stage">
              <div className="intro">
                <div className="kicker">
                  <GraduationCap />
                  Student portal
                </div>
                <h1>
                  Find your <span>exam seat</span>
                </h1>
                <p>Check your exam hall, bench and seat number in seconds.</p>
              </div>
              <div className="art" aria-hidden="true">
                <div className="orbit" />
                <div className="orbit second" />
                <svg className="route" viewBox="0 0 600 520" fill="none">
                  <path
                    d="M57 293C-27 231 5 174 79 187S176 104 123 109C68 115 162 196 262 83M372 86Q554 1 552 157Q550 197 587 225"
                    stroke="#769aff"
                    strokeWidth="2"
                    strokeDasharray="7 8"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="57"
                    cy="293"
                    r="7"
                    stroke="#638bfa"
                    strokeWidth="4"
                    fill="white"
                  />
                  <circle
                    cx="587"
                    cy="225"
                    r="6"
                    stroke="#638bfa"
                    strokeWidth="4"
                    fill="white"
                  />
                </svg>
                <img
                  src="/desk.webp"
                  fetchPriority="high"
                  width="1536"
                  height="1024"
                  alt=""
                />
              </div>
              <form
                className="searchCard"
                onSubmit={(e) => {
                  e.preventDefault();
                  search();
                }}
              >
                <label>
                  Examination
                  <div className="control">
                    <CalendarDays />
                    <select
                      aria-label="Examination"
                      disabled={busy || loading}
                      value={exam}
                      className={!exam ? "placeholder" : ""}
                      onChange={(ev) => {
                        setExam(ev.target.value);
                        setHint("");
                      }}
                    >
                      <option value="">
                        {loading
                          ? "Loading examinations…"
                          : "Select examination"}
                      </option>
                      {!loading && !data.exams.length && (
                        <option disabled>No published examinations yet</option>
                      )}
                      {data.exams.map((e) => (
                        <option key={e.id} value={e.id}>
                          {title(e)}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
                <label>
                  Register number or name
                  <div className="control">
                    <UserRound />
                    <input
                      ref={input}
                      maxLength={100}
                      disabled={busy}
                      value={term}
                      autoComplete="off"
                      placeholder="Register no. or full name"
                      onChange={(ev) => {
                        setTerm(ev.target.value);
                        setHint("");
                      }}
                    />
                    {term && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        className="clear icon"
                        onClick={() => {
                          setTerm("");
                          setHint("");
                          input.current?.focus();
                        }}
                      >
                        <X />
                      </button>
                    )}
                  </div>
                </label>
                <button
                  type="submit"
                  className="primary find"
                  disabled={busy || loading}
                >
                  {busy || loading ? (
                    <Wait />
                  ) : error ? (
                    <RefreshCw />
                  ) : (
                    <Search />
                  )}
                  {error ? "Retry connection" : "Find my seat"}
                </button>
                {(hint || error) && (
                  <Note warning={!!error}>{error || hint}</Note>
                )}
              </form>
            </div>
          </main>
          <section className="essentials wrap">
            <h2>Exam day reminders</h2>
            <div className="tips">
              {[
                [
                  IdCard,
                  "Bring your ID",
                  "Carry your college ID and hall ticket.",
                ],
                [
                  Clock3,
                  "Arrive early",
                  "Reach your exam hall well before the start time.",
                ],
                [
                  BellOff,
                  "Switch off devices",
                  "Keep phones and smartwatches outside the exam hall.",
                ],
              ].map(([Icon, t, body]: any) => (
                <div className="tip" key={t}>
                  <span>
                    <Icon />
                  </span>
                  <div>
                    <h3>{t}</h3>
                    <p>{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
      <footer>
        <div className="wrap between">
          <span>
            © {new Date().getFullYear()} ExamSeat
            {data.college ? " · " + data.college : ""}
          </span>
          <button className="link" onClick={openHelp}>
            <CircleHelp />
            Need help?
          </button>
        </div>
      </footer>
      {help && (
        <Modal title="Student help" close={() => setHelp(false)}>
          <div className="help">
            <h3>How do I find my seat?</h3>
            <p>
              Choose your exam and enter your full register number or your name
              exactly as registered. You don’t need an account.
            </p>
            <h3>My name appears more than once</h3>
            <p>
              Use the visible digits and department to choose your entry. Search
              by register number to confirm your full number.
            </p>
            <h3>My exam or seat is missing</h3>
            <p>
              Only published seating plans appear here. Check the exam date and
              session, then contact your college exam office if you still can’t
              find your seat.
            </p>
            <button
              className="outline"
              onClick={() => {
                setHelp(false);
                location.hash = "exams";
              }}
            >
              <BookOpenCheck />
              View examinations
            </button>
          </div>
        </Modal>
      )}
      {result && selected && (
        <Modal
          title={result.matches ? "Choose your record" : "Your exam seat"}
          close={() => setResult(null)}
        >
          {result.matches ? (
            <div className="stack">
              {result.matches.map((m) => (
                <button
                  className="match"
                  disabled={busy}
                  key={m.pick}
                  onClick={() => search(m.pick)}
                >
                  <strong>
                    {m.full_name} · {m.register_number}
                  </strong>
                  <small>
                    {m.department_name} · Semester {m.semester}
                  </small>
                </button>
              ))}
              {hint && <Note warning>{hint}</Note>}
            </div>
          ) : (
            <div className="ticket stack">
              <div>
                <h3>
                  <CheckCircle2 /> {result.full_name}
                </h3>
                <p>
                  {result.register_number} · {result.department_name} · Year{" "}
                  {year(result.semester!)} · Semester {result.semester}
                </p>
              </div>
              <div className="numbers">
                {[
                  ["Room", result.room_number],
                  ["Bench", result.bench_number],
                  [
                    "Position",
                    position(result.seat_position!, result.seats_per_bench!),
                  ],
                ].map(([l, v]) => (
                  <div key={l}>
                    <small>{l}</small>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
              <div className="row">
                <MapPin />
                {result.building_name} · {result.block_name} · Floor{" "}
                {result.floor_number}
              </div>
              <ExamLine e={selected} />
              <button className="primary" onClick={() => window.print()}>
                <Printer />
                Print seat details
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
function App() {
  const [page, setPage] = useState(location.hash.slice(1));
  useEffect(() => {
    const change = () => setPage(location.hash.slice(1));
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  return page.startsWith("admin") ? (
    <Suspense
      fallback={
        <div className="center">
          <Wait />
        </div>
      }
    >
      <Admin page={page.split("/")[1] || "dashboard"} />
    </Suspense>
  ) : (
    <StudentPortal page={page} />
  );
}
createRoot(document.getElementById("root")!).render(<App />);
