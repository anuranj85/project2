import test from "node:test";
import assert from "node:assert/strict";
import { parseStudents } from "../src/files.ts";
import type { Data } from "../src/model.ts";
import writeSheet from "write-excel-file/universal-single-thread";
import { readSheet } from "read-excel-file/universal-single-thread";
const data = {
  departments: [{ id: "cs", department_code: "CS" }],
  students: [],
} as unknown as Data;
const fields =
  "register_number,full_name,department_code,semester,class_name,academic_year,email";
const row = "0001,Test Student,CS,5,A,2026-27,";
const file = (line: string) => new File([fields + "\n" + line], "import.csv");
test("CSV numbers, duplicates, departments and semesters", async () => {
  const rows = await parseStudents(file(row), data);
  assert.equal(rows[0].register_number, "0001");
  await assert.rejects(
    parseStudents(file(row + "\n" + row), data),
    /Duplicate/,
  );
  await assert.rejects(
    parseStudents(file(row.replace("CS", "NO")), data),
    /Unknown/,
  );
  await assert.rejects(
    parseStudents(file(row.replace(",5,", ",7,")), data),
    /Semester/,
  );
});
test("Excel workbook imports with text registration numbers", async () => {
  const book = await writeSheet([fields.split(","), row.split(",")]).toBlob();
  const r = await parseStudents(new File([book], "roster.xlsx"), data);
  assert.deepEqual(r, await parseStudents(file(row), data));
});
test("PDF, CSV, and Excel produce readable documents", async () => {
  const rows = [
    ["Register", "Name"],
    ["0001", "A Student"],
    ["0002", "=formula"],
  ];
  const blobs: Blob[] = [];
  for (const type of ["PDF", "CSV", "Excel"]) {
    const { reportBytes } = await import("../src/files.ts");
    const blob = await reportBytes(
      type,
      rows,
      "College / Sample exam",
      "23 Jan 2027  |  Morning",
      "Classroom list",
    );
    blobs.push(blob as Blob);
  }
  assert.equal((await blobs[0].text()).slice(0, 4), "%PDF");
  assert.match(await blobs[1].text(), /'=formula/);
  const book = await readSheet(blobs[2]);
  assert.equal(book[4][0], "0001");
  assert.equal(book[5][1], "=formula");
});
