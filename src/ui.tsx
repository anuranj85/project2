import { useEffect, useRef, type ReactNode } from "react";
import { X, LoaderCircle, Info, CalendarDays, Clock3 } from "lucide-react";
import { type ExamInfo, date, timing } from "./model";
export function Logo({ college = "" }: { college?: string }) {
  return (
    <a className="logo" href="#home" aria-label="ExamSeat home">
      <img width="42" height="42" src="/mark.svg" alt="" />
      <b>
        Exam<span>Seat</span>
      </b>
      {college && <small>{college}</small>}
    </a>
  );
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="between">
        <h2>{title}</h2>
        <button
          type="button"
          className="icon"
          onClick={close}
          aria-label="Close"
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Note({
  children,
  warning = false,
}: {
  children: ReactNode;
  warning?: boolean;
}) {
  return (
    <div role="alert" className={"note " + (warning ? "warn" : "")}>
      <Info size={18} />
      <div>{children}</div>
    </div>
  );
}
export function Wait() {
  return <LoaderCircle aria-label="Loading" className="spin" size={21} />;
}
export function ExamLine({ e }: { e: ExamInfo }) {
  return (
    <div className="examline">
      <strong>{e.exam_name}</strong>
      <div className="row">
        <CalendarDays />
        {date(e.exam_date)}
        <Clock3 />
        {e.session} · {timing(e)}
      </div>
      {e.instructions && <div className="instructions">{e.instructions}</div>}
    </div>
  );
}
