import type { Data } from "./model";
import Papa from "papaparse";
import { unzipSync } from "fflate";
const headers = [
  "register_number",
  "full_name",
  "department_code",
  "semester",
  "class_name",
  "academic_year",
  "email",
];
function download(bytes: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const csv = (rows: string[][], name: string) =>
  download(csvBytes(rows), "text/csv;charset=utf-8", name + ".csv");
const csvBytes = (rows: string[][]) =>
  "\ufeff" + Papa.unparse(rows, { escapeFormulae: true });
export function template() {
  csv([headers], "ExamSeat-students");
}
export async function parseStudents(file: File, d: Data) {
  if (!file.size || file.size > 5 * 1024 * 1024)
    throw Error("Choose a nonempty file up to 5 MB.");
  let table: string[][] = [];
  if (/\.csv$/i.test(file.name)) {
    const parsed = Papa.parse<string[]>(await file.text(), {
      skipEmptyLines: "greedy",
      delimitersToGuess: [",", ";", "\t"],
    });
    if (parsed.errors.length)
      throw Error("Invalid CSV. " + parsed.errors[0].message);
    table = parsed.data;
  } else if (/\.xlsx$/i.test(file.name)) {
    const bytes = await file.arrayBuffer();
    let total = 0,
      entries = 0;
    const worksheets = unzipSync(new Uint8Array(bytes), {
      filter: (f) => {
        total += f.originalSize;
        if (
          ++entries > 500 ||
          total > 25 * 1024 * 1024 ||
          /externalLinks|vbaProject/i.test(f.name)
        )
          throw Error("Unsupported workbook. Export the sheet as CSV.");
        return /^xl\/worksheets\/sheet\d+\.xml$/i.test(f.name);
      },
    });
    for (const xml of Object.values(worksheets)) {
      const content = new TextDecoder().decode(xml);
      if (/<(?:\w+:)?(?:f|hyperlink)(?:\s|>)/i.test(content))
        throw Error("Use plain text instead of formulas or links.");
      for (const m of content.matchAll(/\br="([A-Z]+)([0-9]+)"/g)) {
        if (m[1].length > 1 || m[1] > "J" || Number(m[2]) > 5001)
          throw Error("Use template columns and up to 5,000 students.");
      }
    }
    const { readSheet } =
      await import("read-excel-file/universal-single-thread");
    const sheet = await readSheet(bytes);
    table = sheet
      .map((row) => row.map((c) => String(c ?? "")))
      .filter((row) => row.some((c) => c.trim()));
  } else throw Error("Choose a CSV or .xlsx file.");
  const cols = table.shift()?.map((s) => s.trim().toLowerCase()) || [];
  if (
    !headers.slice(0, -1).every((k) => cols.includes(k)) ||
    new Set(cols).size !== cols.length ||
    cols.some((k) => !headers.includes(k))
  )
    throw Error("Column names must match the template. Email is optional.");
  if (table.length < 1 || table.length > 5000)
    throw Error("Import 1 to 5,000 records per file.");
  const existing = new Set(
    d.students.map((s) => s.register_number.toUpperCase()),
  );
  return table.map((row, i) => {
    const get = (name: string) => (row[cols.indexOf(name)] ?? "").trim();
    function fail(msg: string): never {
      throw Error("Record " + (i + 1) + " — " + msg);
    }
    const register_number = get("register_number").toUpperCase(),
      full_name = get("full_name"),
      semester = Number(get("semester")),
      class_name = get("class_name"),
      academic_year = get("academic_year"),
      email = get("email");
    const dep = d.departments.find(
      (a) => a.department_code === get("department_code").toUpperCase(),
    );
    if (
      row.length > cols.length ||
      !full_name ||
      full_name.length > 100 ||
      !class_name ||
      class_name.length > 60 ||
      academic_year.length < 4 ||
      academic_year.length > 20
    )
      fail("Check the name, class, academic year and number of columns.");
    if (!/^[A-Z0-9][A-Z0-9._/-]{0,39}$/.test(register_number))
      fail("Invalid register number.");
    if (existing.has(register_number))
      fail("Duplicate register number " + register_number);
    existing.add(register_number);
    if (!dep) fail("Unknown department code.");
    if (!Number.isInteger(semester) || semester < 1 || semester > 6)
      fail("Semester must be 1 to 6.");
    if (
      email &&
      (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    )
      fail("Invalid email.");
    return {
      register_number,
      full_name,
      semester,
      class_name,
      academic_year,
      email,
      department_id: dep!.id,
    };
  });
}
export async function exportReport(
  type: string,
  rows: string[][],
  head: string,
  description: string,
  kind: string,
) {
  const name = "ExamSeat-" + kind.replaceAll(" ", "-");
  const data = await reportBytes(type, rows, head, description, kind);
  download(
    data,
    data.type,
    name + ({ PDF: ".pdf", Excel: ".xlsx", CSV: ".csv" }[type] || ""),
  );
}
export async function reportBytes(
  type: string,
  rows: string[][],
  head: string,
  description: string,
  kind: string,
) {
  if (type === "CSV")
    return new Blob([csvBytes(rows)], { type: "text/csv;charset=utf-8" });
  if (type === "Excel") {
    const { default: writeSheet } =
      await import("write-excel-file/universal-single-thread");
    const meta = [head, description, kind].map((value, i) => [
      {
        value,
        columnSpan: rows[0].length,
        fontSize: i === 0 ? 15 : 11,
        textColor: "#16386e",
        fontWeight: "bold" as const,
        height: i === 0 ? 28 : 22,
      },
    ]);
    const labels = rows[0].map((value) => ({
      value,
      textColor: "#ffffff",
      backgroundColor: "#2456ec",
      fontWeight: "bold" as const,
      height: 22,
    }));
    const columns = rows[0].map((_, i) => ({
      width: Math.min(48, Math.max(14, ...rows.map((r) => r[i].length + 4))),
    }));
    return writeSheet([...meta, labels, ...rows.slice(1)], {
      sheet: "Seating plan",
      orientation: "landscape",
      columns,
    }).toBlob();
  }
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  pdf.setFontSize(15);
  const heading = pdf.splitTextToSize(head, 770);
  pdf.setFontSize(10);
  const lines = pdf.splitTextToSize(description + "  |  " + kind, 770);
  const top = 36 + heading.length * 18 + lines.length * 13;
  autoTable(pdf, {
    head: [rows[0]],
    body: rows.slice(1),
    margin: { top, left: 32, right: 32, bottom: 40 },
    styles: { fontSize: 9, cellPadding: 6 },
    showHead: "everyPage",
    rowPageBreak: "avoid",
    headStyles: { fillColor: [30, 77, 184] },
    didDrawPage: ({ pageNumber }) => {
      pdf.setTextColor(20, 47, 89);
      pdf.setFontSize(15);
      pdf.text(heading, 32, 31);
      pdf.setFontSize(10);
      pdf.text(lines, 32, 35 + heading.length * 18);
      pdf.text("ExamSeat   /   " + pageNumber, 32, 570);
    },
  });
  return new Blob([pdf.output("arraybuffer")], { type: "application/pdf" });
}
