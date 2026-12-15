import { useEffect, useState, type FormEvent } from "react";
import {
  LayoutDashboard,
  Users,
  School,
  CalendarDays,
  DoorOpen,
  Armchair,
  FileDown,
  History,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  RefreshCw,
  MapPin,
  Plus,
  KeyRound,
  LockKeyhole,
  BookOpen,
} from "lucide-react";
import { db, rpc, message, key, url } from "./db";
import { Logo, Note, Wait } from "./ui";
import { type Data, type Save, date, timing, sum } from "./model";
import Manager from "./Manager";
import Seating from "./Seating";
import Reports from "./Reports";
import "./admin.css";
const nav = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["students", "Students", Users],
  ["departments", "Departments", School],
  ["exams", "Examinations", CalendarDays],
  ["rooms", "Classrooms", DoorOpen],
  ["seating", "Seat allocation", Armchair],
  ["reports", "Reports", FileDown],
  ["history", "Exam history", History],
  ["settings", "Settings", Settings],
] as const;
export const go = (p: string) => {
  location.hash = "admin/" + p;
};
function SignIn() {
  const [setup, setSetup] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const fd = new FormData(event.currentTarget);
    const email = String(fd.get("email")).trim(),
      password = String(fd.get("password"));
    try {
      if (setup) {
        const res = await fetch(url + "/functions/v1/activate", {
          method: "POST",
          headers: { apikey: key, "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, code: fd.get("code") }),
        });
        const body = await res.json();
        if (!res.ok || body.error)
          throw Error(body.error || "Activation failed. Please try again.");
        setSetup(false);
      }
      if (!setup && !email.includes("@")) {
        const res = await fetch(url + "/functions/v1/alias-login", {
          method: "POST",
          headers: { apikey: key, "Content-Type": "application/json" },
          body: JSON.stringify({ username: email, password }),
        });
        const result = await res.json();
        if (!res.ok || !result.access_token || !result.refresh_token)
          throw Error(result.error || "Invalid username or password.");
        const { error } = await db.auth.setSession({
          access_token: result.access_token,
          refresh_token: result.refresh_token,
        });
        if (error) throw error;
        return;
      }
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth center">
      <Logo />
      <form className="panel stack" onSubmit={login}>
        <div className="shield">
          <ShieldCheck />
        </div>
        <div>
          <h1>{setup ? "Set up administrator" : "Admin login"}</h1>
          <p>
            {setup
              ? "Use the private setup code to create the first administrator."
              : "Sign in to manage exams and seating plans."}
          </p>
        </div>
        {setup && (
          <label>
            One-time setup code
            <input required name="code" type="password" autoComplete="off" />
          </label>
        )}
        <label>
          {setup ? "Email address" : "Email or username"}
          <input
            key={setup ? "createEmail" : "identifier"}
            type={setup ? "email" : "text"}
            maxLength={254}
            name="email"
            required
            autoComplete={setup ? "email" : "username"}
            placeholder={setup ? "you@college.edu" : "Enter email or username"}
          />
        </label>
        <label>
          Password
          <input
            name="password"
            key={String(setup)}
            type="password"
            minLength={setup ? 12 : 1}
            required
            maxLength={setup ? 72 : 300}
            placeholder={
              setup ? "At least 12 characters" : "Enter your password"
            }
            autoComplete={setup ? "new-password" : "current-password"}
          />
        </label>
        {error && <Note warning>{error}</Note>}
        <button disabled={busy} className="primary">
          {busy ? <Wait /> : <LockKeyhole />}
          {setup ? "Create account and sign in" : "Sign in"}
        </button>
        <button
          className="link"
          type="button"
          onClick={() => {
            setError("");
            setSetup(!setup);
          }}
        >
          {setup ? "Back to sign in" : "First-time admin setup"}
        </button>
      </form>
      <a className="link" href="#home">
        <MapPin />
        Student portal
      </a>
    </div>
  );
}
function Dashboard({
  d,
  choose,
}: {
  d: Data;
  choose: (id: string, p: string) => void;
}) {
  const available = d.rooms.filter((r) => r.status),
    open = d.exams.filter((e) => e.status !== "Completed");
  const upcoming = open
    .filter(
      (e) =>
        e.exam_date >=
        new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" }),
    )
    .reverse();
  const recent = open
    .filter((e) => e.status === "Published")
    .sort((a, b) => b.published_at!.localeCompare(a.published_at!));
  return (
    <div className="stack">
      <div className="metrics">
        {(
          [
            ["Students", d.students.length, Users, "students"],
            ["Departments", d.departments.length, School, "departments"],
            ["Examinations", d.exams.length, CalendarDays, "exams"],
            ["Classrooms", d.rooms.length, DoorOpen, "rooms"],
            ["Available capacity", sum(available), Armchair, "rooms"],
            [
              "Seats in active plans",
              open.reduce((a, e) => a + e.seats.length, 0),
              BookOpen,
              "seating",
            ],
          ] as const
        ).map(([t, n, I, p]) => (
          <button key={t} className="panel metric" onClick={() => go(p)}>
            <I />
            <span>{t}</span>
            <b>{n}</b>
          </button>
        ))}
      </div>
      {(!d.students.length || !available.length || !open.length) && (
        <section className="panel stack">
          <h2>Prepare your first exam</h2>
          <p>
            Import the student list, add available rooms and create an
            examination. Review the seating plan before publishing it to
            students.
          </p>
          <div className="row">
            {[
              ["students", "Students"],
              ["rooms", "Classrooms"],
              ["exams", "Examinations"],
            ].map(([p, t]) => (
              <button key={p} onClick={() => go(p)} className="outline">
                <Plus />
                {t}
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="cols">
        {[
          ["Upcoming examinations", upcoming],
          ["Recently published", recent],
        ].map(([t, es]) => (
          <div key={String(t)} className="panel stack">
            <h3>{String(t)}</h3>
            {(es as Data["exams"]).slice(0, 5).map((e) => (
              <button
                key={e.id}
                className="match"
                onClick={() => choose(e.id, "seating")}
              >
                {e.exam_name}
                <small>
                  {date(e.exam_date)} · {timing(e)} · {e.status}
                </small>
              </button>
            ))}
            {!es.length && <p>No examinations to show.</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
function SettingsPanel({
  d,
  save,
  email,
}: {
  d: Data;
  save: Save;
  email: string;
}) {
  const [info, setInfo] = useState("");
  return (
    <div className="cols">
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          save("settings", {
            college: new FormData(e.currentTarget).get("college"),
          });
        }}
      >
        <h3>College details</h3>
        <label>
          College name
          <input
            name="college"
            maxLength={100}
            defaultValue={d.college}
            placeholder="Enter college name"
          />
        </label>
        <button className="primary">Save changes</button>
      </form>
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          setInfo("Updating…");
          const { error } = await db.auth.updateUser({
            password: String(new FormData(f).get("pwd")),
          });
          setInfo(error ? error.message : "Password updated");
          f.reset();
        }}
      >
        <h3>Administrator</h3>
        <p>{email}</p>
        <label>
          New password
          <input
            name="pwd"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
            placeholder="At least 12 characters"
          />
        </label>
        <button className="outline">
          <KeyRound />
          Update password
        </button>
        {info && <Note>{info}</Note>}
      </form>
    </div>
  );
}
export default function Admin({ page }: { page: string }) {
  const [email, setEmail] = useState<string | null>(),
    [data, setData] = useState<Data>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [menu, setMenu] = useState(false),
    [exam, setExam] = useState("");
  useEffect(() => {
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      setEmail(session?.user.email || null);
      if (!session) {
        setData(undefined);
        setError("");
      }
    });
    return () => subscription.unsubscribe();
  }, []);
  async function load() {
    setError("");
    setData(await rpc<Data>("admin_data"));
  }
  function refresh() {
    setBusy(true);
    return load()
      .catch((e) => setError(message(e)))
      .finally(() => setBusy(false));
  }
  useEffect(() => {
    if (email) refresh();
  }, [email]);
  useEffect(() => {
    setMenu(false);
    setError("");
    window.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(""), 3600);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  async function logout() {
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error) setError(error.message);
    else location.hash = "admin";
  }
  const save: Save = async (op, p, success = "Changes saved") => {
    if (!data || busy) return false;
    setBusy(true);
    setError("");
    let saved = false;
    try {
      await rpc("manage", { op, p, version: data.revision });
      saved = true;
      await load();
      setNotice(success);
      return true;
    } catch (e) {
      const msg = (saved ? "Saved. Refresh to see changes. " : "") + message(e);
      setError(msg);
      if (document.querySelector("dialog[open]")) window.alert(msg);
      return saved;
    } finally {
      setBusy(false);
    }
  };
  const choose = (id: string, p: string) => {
    setExam(id);
    go(p);
  };
  if (email === undefined)
    return (
      <div className="center">
        <Wait />
      </div>
    );
  if (!email) return <SignIn />;
  if (!data)
    return (
      <div className="center">
        {error ? (
          <>
            <Note warning>{error}</Note>
            <button className="outline" onClick={refresh}>
              Retry
            </button>
            <button className="link" onClick={logout}>
              Sign out
            </button>
          </>
        ) : (
          <Wait />
        )}
      </div>
    );
  const current = nav.find((n) => n[0] === page) || nav[0];
  const props = { d: data, save, choose, exam, setExam, page };
  return (
    <div className="admin">
      <aside className={menu ? "show" : ""}>
        <div className="between">
          <Logo />
          <button
            className="icon mobile"
            onClick={() => setMenu(false)}
            aria-label="Close menu"
          >
            <X />
          </button>
        </div>
        <div className="navlist">
          {nav.map(([p, t, I]) => (
            <a
              key={p}
              className={current[0] === p ? "selected" : ""}
              href={"#admin/" + p}
              onClick={() => setMenu(false)}
            >
              <I />
              {t}
            </a>
          ))}
        </div>
        <div className="account">
          <a href="#home">
            <MapPin />
            Student portal
          </a>
          <small>{email}</small>
          <button onClick={logout}>
            <LogOut />
            Sign out
          </button>
        </div>
      </aside>
      {menu && (
        <button
          aria-label="Close navigation"
          className="overlay"
          onClick={() => setMenu(false)}
        />
      )}
      <main className="workspace">
        <div className="between pagehead">
          <div className="row">
            <button
              className="icon mobile"
              onClick={() => setMenu(true)}
              aria-label="Open menu"
            >
              <Menu />
            </button>
            <h1>{current[1]}</h1>
          </div>
          <button
            className="outline"
            disabled={busy}
            aria-label="Refresh"
            onClick={refresh}
          >
            {busy ? <Wait /> : <RefreshCw />}
            <span>Refresh</span>
          </button>
        </div>
        {error && <Note warning>{error}</Note>}
        {current[0] === "dashboard" ? (
          <Dashboard {...props} />
        ) : page === "settings" ? (
          <SettingsPanel {...props} email={email} />
        ) : page === "seating" ? (
          <Seating {...props} />
        ) : page === "reports" ? (
          <Reports {...props} />
        ) : (
          <Manager key={page} {...props} />
        )}
      </main>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {busy && (
        <div className="saving">
          <Wait />
        </div>
      )}
    </div>
  );
}
