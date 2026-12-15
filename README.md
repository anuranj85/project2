# ExamSeat

ExamSeat is a React and TypeScript web application for one college. Students use the public portal. Administrators sign in through Supabase Auth and save changes to Supabase PostgreSQL.

## First use on the deployed site

1. Choose **Admin login** and **First-time admin setup**. Enter the one-use code supplied privately to the owner, an email you control and a unique password of 12–72 characters. The code is valid for 30 days from provisioning and is consumed after activation. Keep it and your password private. Once activated, sign in with your email or the alternate username **adminps**, using the same password.
2. Open **Settings** and enter the college name. You can also change your password here. Use **Sign out** on shared devices.
3. Open **Students** and choose **Import** or **Add student**. The CSV template is included here and available on the site. You can also use the first sheet of an Excel .xlsx workbook with the same headings. Use plain text for register numbers so Excel preserves leading zeros.
4. Under **Classrooms**, add building, block, floor, room, benches and seats per bench. Mark only available rooms as active.
5. Create a draft under **Examinations**. Choose participating departments and semesters, enter times in local campus time and include any instructions.
6. In **Seat allocation**, select the exam, review the list of students and select rooms. All eligible students are selected for a new plan. The filters change what is shown. Use **Clear shown** or the checkboxes to change who attends. Attendance is based on department and semester, so review class, academic year and any exceptions before publishing.
7. Pick a method and generate seats. Department separation shuffles within departments and uses free positions as gaps. It tries to separate immediate neighbours on the same bench. It does not model the physical distance between benches. Remaining conflicts are highlighted. Standard random allocation ignores department. Manual starts with empty seats. Clicking a seat lets you assign, move, swap or remove a student.
8. Check all rooms. Save the draft, then publish. An incomplete plan can be saved but every selected student must be seated before publication. To make edits, unpublish first. Overlapping published examinations cannot share a room or student.
9. Use **Reports** to download the last saved plan as PDF, Excel or CSV. Use Excel or CSV for names that require writing systems outside the PDF font’s Latin coverage. To close a published exam, use **Complete**. This permanently archives the plan and removes it from public lookup. Find past plans under **Exam history**. Copy the exam details into a new draft and reuse the classrooms in the new allocation.

## Import format

Use 1 to 5,000 students per file, up to 5 MB. A validation error blocks the whole batch. Registration numbers are unique, uppercased, and allow letters, digits, periods, slashes, hyphens and underscores. Use the header row in ExamSeat-students.csv. The email column is optional. Use a class or batch identifier and an academic year such as 2026-27. Semester 1 or 2 means Year 1, 3 or 4 means Year 2, and 5 or 6 means Year 3.

| Code | Department |
| --- | --- |
| BCOM | BCom |
| BBA | BBA |
| CS | BSc CS |
| DE | Development Economics |
| PHY | BSc Physics |
| MB | BSc Microbiology |

## Running the project locally

Use Node.js 24 and npm. Extract the archive, open a terminal in the project directory, and run the following commands.

```sh
npm ci
npm test
npm run build
npm run dev
```

Open the address Vite prints. Both environment files contain only the public Supabase URL and publishable browser key. They point to the configured database. Use a separate development project before making test changes. Tests use temporary in-memory PostgreSQL and generated records and do not call the live database.

## Provisioning a separate project

The live project is already initialized. These steps are for a new Supabase project only.

1. Run supabase/schema.sql once using the SQL editor on an empty Supabase project. Keep seat_private outside the schemas exposed to the Data API. The schema creates all tables, checks, indexes, role grants, RLS rules, functions and departments.
2. For a single admin without a setup code, create a confirmed user under Supabase Authentication → Users. Use the SQL editor to run the following statement with the exact email. Verify that exactly one row was added.

```sql
insert into public.admins (id, email)
select id,email from auth.users where lower(email)=lower('replace-with-your-email@example.com') and email_confirmed_at is not null;
```

3. Alternatively, to enable the one-time setup form in a new project, deploy supabase/activate.ts as a Supabase Edge Function named activate. It authenticates the private setup code itself, so disable gateway JWT verification for this function only. The function uses the built-in server environment. Generate a random setup code on a trusted machine with the following command. Store the code privately. Insert only its SHA-256 digest with the next SQL statement.

```sh
node -e "const c=require('node:crypto'),s=c.randomBytes(24).toString('base64url');console.log(s,c.createHash('sha256').update(s).digest('hex'))"
```

```sql
insert into seat_private.activation(digest,expires_at)
values ('replace-with-64-character-digest',now()+interval '30 days')
on conflict(singleton) do update set digest=excluded.digest,expires_at=excluded.expires_at,reserved_at=null;
```

4. Put the new project URL and publishable key in VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the two environment files. Never use a server secret in either variable. Deploy supabase/alias-login.ts as the alias-login Edge Function with gateway JWT verification disabled for this password login route. It resolves the first administrator on the server and checks the password through Supabase Auth. Both Edge Functions use the built-in server credentials. Never put them in browser code. To restrict extraneous Auth accounts, disable public signups in Supabase Auth. Admin provisioning via the server-side Auth Admin API still works.
5. Deploy the application directory to Vercel using the Vite preset and Node.js 24. Build with npm run build and serve dist. Supply the same two public variables in Vercel if environment files are omitted. The app uses hash routes, including /#admin and /#exams.

## Access and operations

Students do not sign in. Exact-name searches can disclose a published seat to anyone who knows that name, with the register number masked. A register number search shows the full number. Only publish information approved for public access. Do not put private information in exam instructions. The lookup routine has a per-minute throttle. If the institution requires identity verification, add student authentication before using real data.

Only admin IDs have access to the protected database routines. Reload before editing from another device. A version check rejects stale changes. The administrator loads the college roster and exam history as one snapshot, intended for a single college. Arrange regular database backups, restrict access to exported files, and follow the college’s retention policy. Use Supabase Authentication to reset an administrator password if it is lost. The setup code cannot be reused to recover an existing account.

## Verification

The tests cover allocations for six departments, unequal room layouts, shortages, duplicate prevention, permission checks, masked lookups, publication, unpublishing, snapshots, import validation and downloadable files. Before the first real exam, test with an authorized small roster, verify the seat labels against physical rooms and confirm the published lookup from a second device.
