import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
test("roles, enrollment, seat checks, publication and frozen history", async () => {
  const db = new PGlite();
  const sql = (s: string) => db.exec(s);
  const uid = "11111111-1111-4111-8111-111111111111";
  await sql(
    `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select '${uid}'::uuid$$;insert into auth.users values ('${uid}');`,
  );
  await sql(readFileSync("supabase/schema.sql", "utf8"));
  await sql("set role anon;select public.portal()");
  await assert.rejects(
    sql("select * from public.students"),
    /permission denied/,
  );
  await assert.rejects(sql("select public.admin_data()"), /permission denied/);
  await sql("set role authenticated");
  await assert.rejects(
    sql("select public.admin_data()"),
    /Administrator access/,
  );
  await sql(
    `reset role;insert into seat_private.activation(digest,expires_at) values('test',now()+interval '1 hour');set role service_role;select public.reserve_activation('test');select public.finish_activation('test','${uid}','admin@example.test');set role authenticated;`,
  );
  const one = async (s: string, args: any[] = []) =>
    Object.values((await db.query<any>(s, args)).rows[0])[0] as any;
  const state = () => one("select public.admin_data()");
  const change = async (op: string, p: any) =>
    one("select public.manage($1,$2,$3)", [
      op,
      JSON.stringify(p),
      (await state()).revision,
    ]);
  const dep = (await state()).departments;
  assert.equal(dep.length, 6);
  const student = {
    register_number: "AB9900",
    full_name: "Test Name",
    department_id: dep[0].id,
    semester: 1,
    class_name: "A",
    academic_year: "2026-27",
  };
  await change("student", student);
  await assert.rejects(change("student", student), /Duplicate/);
  await change("import", [
    { ...student, register_number: "CD1234", department_id: dep[1].id },
  ]);
  await change("room", {
    building_name: "Main",
    block_name: "North",
    floor_number: "1",
    room_number: "100",
    number_of_benches: 1,
    seats_per_bench: 2,
    status: true,
  });
  await change("exam", {
    exam_name: "Test exam",
    exam_type: "Internal",
    exam_date: "2027-01-01",
    start_time: "09:00",
    end_time: "12:00",
    semester: [1],
    academic_year: "2026-27",
    session: "Morning",
    departments: dep.map((x: any) => x.id),
  });
  const d = await state(),
    id = d.exams[0].id,
    room = d.rooms[0].id;
  const plan = {
    id,
    students: d.students.map((x: any) => x.id),
    rooms: [room],
    mode: "Separated",
    seats: d.students.map((x: any, i: number) => ({
      student_id: x.id,
      classroom_id: room,
      bench_number: 1,
      seat_position: i + 1,
      allocation_type: "Separated",
    })),
  };
  await change("plan", { ...plan, seats: plan.seats.slice(0, 1) });
  await assert.rejects(change("publish", { id }), /Assign every/);
  await change("plan", plan);
  await assert.rejects(
    change("room", { ...d.rooms[0], seats_per_bench: 1 }),
    /saved plan/,
  );
  await assert.rejects(
    change("room", { ...d.rooms[0], status: false }),
    /saved plan/,
  );
  await assert.rejects(
    one("select public.manage($1,$2,$3)", [
      "settings",
      JSON.stringify({ college: "Stale" }),
      d.revision,
    ]),
    /another session/,
  );
  for (const patch of [
    { seat_position: 1 },
    { student_id: plan.students[0] },
    { bench_number: 2 },
  ]) {
    await assert.rejects(
      change("plan", {
        ...plan,
        seats: [plan.seats[0], { ...plan.seats[1], ...patch }],
      }),
      /Duplicate|unavailable/,
    );
  }
  const lookup = (term: string, pick = null) =>
    one("select public.lookup($1,$2,$3)", [id, term, pick]);
  assert.deepEqual(await lookup("ab9900"), {});
  await change("publish", { id });
  await sql("set role anon");
  assert.equal((await one("select public.portal()")).exams.length, 1);
  assert.equal((await lookup("AB9900")).room_number, "100");
  assert.equal((await lookup("AB9900")).email, undefined);
  const matches = (await lookup("test name")).matches;
  assert.equal(matches.length, 2);
  assert.match(
    (await lookup("Test Name", matches[0].pick)).register_number,
    /•/,
  );
  await sql("set role authenticated");
  await assert.rejects(change("plan", plan), /locked/);
  await change("exam", {
    ...d.exams[0],
    id: undefined,
    exam_name: "Another session",
  });
  const second = (await state()).exams.find((e: any) => e.id !== id);
  await change("plan", {
    ...plan,
    id: second.id,
    mode: "Manual",
    seats: plan.seats.map((a: any) => ({ ...a, allocation_type: "Manual" })),
  });
  await assert.rejects(
    change("publish", { id: second.id }),
    /Another published exam/,
  );
  await change("delete_exam", { id: second.id });
  await change("unpublish", { id });
  assert.deepEqual(await lookup("test name"), {});
  await change("publish", { id });
  await change("complete", { id });
  await change("delete_student", { id: plan.students[0] });
  assert.equal((await state()).exams[0].archiveStudents.length, 2);
  await assert.rejects(change("delete_exam", { id }), /locked/);
  await db.close();
});
