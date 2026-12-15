-- ExamSeat. Run once in a new Supabase project as its database owner.
create schema if not exists seat_private;
revoke all on schema seat_private from public, anon, authenticated;
create table public.admins(
 id uuid primary key references auth.users(id) on delete cascade, email text unique not null, created_at timestamptz not null default now()
);
create table public.institution(
 id boolean primary key default true check(id), college text not null default '' check(length(college)<=100),
 revision bigint not null default 0
);
insert into public.institution default values;
create table public.departments(
 id uuid primary key default gen_random_uuid(), department_code text unique not null check(department_code ~ '^[A-Z0-9-]{2,16}$'),
 department_name text not null check(length(trim(department_name)) between 2 and 80), created_at timestamptz not null default now()
);
create unique index dept_name on public.departments(lower(trim(department_name)));
insert into public.departments(department_code,department_name) values
 ('BCOM','BCom'),('BBA','BBA'),('CS','BSc CS'),('DE','Development Economics'),('PHY','BSc Physics'),('MB','BSc Microbiology');
create table public.students(
 id uuid primary key default gen_random_uuid(), register_number text unique not null check(register_number ~ '^[A-Z0-9][A-Z0-9./_-]{0,39}$'),
 full_name text not null check(length(trim(full_name)) between 1 and 100), department_id uuid not null references public.departments,
 semester smallint not null check(semester between 1 and 6), class_name text not null check(length(trim(class_name)) between 1 and 60),
 academic_year text not null check(length(academic_year) between 4 and 20), email text check(length(email)<=254 and email ~ '^[^ @]+@[^ @]+[.][^ @]+$'),
 created_at timestamptz not null default now()
);
create index students_dept on public.students(department_id,semester);
create index students_name on public.students(lower(full_name));
create table public.classrooms(
 id uuid primary key default gen_random_uuid(), building_name text not null check(length(trim(building_name)) between 1 and 80),
 block_name text not null check(length(trim(block_name)) between 1 and 50), floor_number text not null check(length(trim(floor_number)) between 1 and 30),
 room_number text not null check(length(trim(room_number)) between 1 and 30), number_of_benches int not null check(number_of_benches between 1 and 300),
 seats_per_bench int not null check(seats_per_bench between 1 and 10), total_capacity int generated always as (number_of_benches*seats_per_bench) stored,
 status boolean not null default true, created_at timestamptz not null default now()
);
create unique index room_name on public.classrooms(lower(building_name),lower(block_name),lower(floor_number),lower(room_number));
create table public.examinations(
 id uuid primary key default gen_random_uuid(), exam_name text not null check(length(trim(exam_name)) between 2 and 120),
 exam_type text not null check(length(exam_type) between 1 and 45), exam_date date not null,
 start_time time not null, end_time time not null check(end_time>start_time), semester smallint[] not null
 check(cardinality(semester) between 1 and 6 and semester <@ array[1,2,3,4,5,6]::smallint[]),
 academic_year text not null check(length(academic_year) between 4 and 20), session text not null check(length(trim(session)) between 1 and 50),
 instructions text not null default '' check(length(instructions)<=1500),
 status text not null default 'Draft' check(status in ('Draft','Published','Completed')),
 published_at timestamptz, created_at timestamptz not null default now()
);
create index exam_status on public.examinations(status,exam_date);
create table public.exam_departments(
 id uuid primary key default gen_random_uuid(), exam_id uuid not null references public.examinations on delete cascade,
 department_id uuid not null references public.departments, unique(exam_id,department_id)
);
create index exam_dept on public.exam_departments(department_id);
create table public.exam_students(
 id uuid primary key default gen_random_uuid(), exam_id uuid not null references public.examinations on delete cascade,
 student_id uuid not null references public.students, unique(exam_id,student_id)
);
create index exam_student on public.exam_students(student_id);
create table public.exam_rooms(
 exam_id uuid not null references public.examinations on delete cascade, classroom_id uuid not null references public.classrooms, primary key(exam_id,classroom_id)
);
create index exam_room on public.exam_rooms(classroom_id);
create table public.seating_allocations(
 id uuid primary key default gen_random_uuid(), exam_id uuid not null, student_id uuid not null, classroom_id uuid not null,
 bench_number int not null check(bench_number>0), seat_position int not null check(seat_position>0),
 allocation_type text not null check(allocation_type in ('Manual','Random','Separated')), created_at timestamptz not null default now(),
 foreign key (exam_id,student_id) references public.exam_students(exam_id,student_id) on delete cascade,
 foreign key (exam_id,classroom_id) references public.exam_rooms(exam_id,classroom_id) on delete cascade,
 unique(exam_id,student_id), unique(exam_id,classroom_id,bench_number,seat_position)
);
create table public.exam_settings(
 id uuid primary key default gen_random_uuid(), exam_id uuid not null unique references public.examinations on delete cascade,
 allocation_mode text not null default 'Separated' check(allocation_mode in ('Manual','Random','Separated')),
 department_separation_enabled boolean generated always as (allocation_mode='Separated') stored, archive jsonb, created_at timestamptz not null default now()
);
create table seat_private.activation(singleton boolean primary key default true check(singleton), digest text not null, expires_at timestamptz not null, reserved_at timestamptz);
create table seat_private.lookups(fingerprint text primary key, period timestamptz not null, hits int not null);
alter table seat_private.activation enable row level security;
alter table seat_private.lookups enable row level security;
-- API clients have no direct table access. Only narrow, explicitly granted RPCs are exposed.
do $$ declare t text;
begin
 foreach t in array array['admins','institution','departments','students','classrooms','examinations','exam_departments','exam_students','exam_rooms','seating_allocations','exam_settings'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on table public.%I from public,anon,authenticated',t);
  execute format('create policy rpc_only on public.%I for all to anon,authenticated using (false) with check (false)',t);
 end loop;
end $$;
create function seat_private.check_seat() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select 1 from public.classrooms where id=new.classroom_id and status and new.bench_number<=number_of_benches and new.seat_position<=seats_per_bench)
 or not exists(select 1 from public.examinations where id=new.exam_id and status='Draft')
 then raise exception 'Seat unavailable or exam locked'; end if;
 return new;
end $$;
create trigger enforce_capacity before insert or update on public.seating_allocations for each row execute function seat_private.check_seat();

create function seat_private.plan(e uuid) returns jsonb language sql stable set search_path='' as $$
select jsonb_build_object(
 'departments',coalesce((select jsonb_agg(d.department_id) from public.exam_departments d where d.exam_id=e),'[]'),
 'students',coalesce((select jsonb_agg(s.student_id) from public.exam_students s where s.exam_id=e),'[]'),
 'rooms',coalesce((select jsonb_agg(r.classroom_id) from public.exam_rooms r where r.exam_id=e),'[]'),
 'seats',coalesce((select jsonb_agg(jsonb_build_object('student_id',a.student_id,'classroom_id',a.classroom_id,'bench_number',a.bench_number,'seat_position',a.seat_position,'allocation_type',a.allocation_type)) from public.seating_allocations a where a.exam_id=e),'[]'))
$$;
create function seat_private.admin_data() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.admins where id=(select auth.uid())) then raise exception 'Administrator access required'; end if;
 return jsonb_build_object(
 'college',(select college from public.institution),'revision',(select revision from public.institution),
 'departments',coalesce((select jsonb_agg(d order by department_name) from public.departments d),'[]'),
 'students',coalesce((select jsonb_agg(s order by register_number) from public.students s),'[]'),
 'rooms',coalesce((select jsonb_agg(r order by building_name,room_number) from public.classrooms r),'[]'),
 'exams',coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('mode',c.allocation_mode) || coalesce(c.archive,seat_private.plan(x.id)) order by x.exam_date desc,x.start_time desc)
 from public.examinations x join public.exam_settings c on c.exam_id=x.id),'[]'));
end $$;

create function seat_private.change(op text, p jsonb, version bigint) returns void language plpgsql security definer set search_path='' as $$
declare k uuid:=nullif(p->>'id','')::uuid; eid uuid:=coalesce(k,gen_random_uuid()); x public.examinations; q jsonb; did uuid;
begin
 if not exists(select 1 from public.admins where id=(select auth.uid())) then raise exception 'Administrator access required'; end if;
 update public.institution set revision=revision+1 where revision=version;
 if not found then raise exception 'Data changed in another session. Refresh and try again.'; end if;
 if op in ('exam','delete_exam','plan','publish','unpublish','complete') and k is not null then
  select * into strict x from public.examinations where id=k for update;
  if x.status='Completed' or (x.status='Published' and op not in ('unpublish','complete')) then raise exception 'This examination is locked'; end if;
 end if;
 if op='settings' then update public.institution set college=trim(p->>'college');
 elsif op in ('department','delete_department') then
  if exists(select 1 from public.exam_departments ed join public.examinations e on e.id=ed.exam_id where ed.department_id=k and e.status='Published') then raise exception 'Unpublish the linked plan before editing'; end if;
  if op='delete_department' then delete from public.departments where id=k;
  else insert into public.departments(id,department_name,department_code) values(eid,trim(p->>'department_name'),upper(trim(p->>'department_code')))
   on conflict(id) do update set department_code=excluded.department_code,department_name=excluded.department_name; end if;
 elsif op='delete_student' then delete from public.students where id=k;
 elsif op in ('student','import') then
  if op='student' then
   if exists(select 1 from public.exam_students es join public.examinations e on e.id=es.exam_id where es.student_id=k and
    (e.status='Published' or not (p->>'semester')::smallint=any(e.semester) or not exists(select 1 from public.exam_departments d where d.exam_id=e.id and d.department_id=(p->>'department_id')::uuid)))
    then raise exception 'Unpublish or update the linked plan before changing this student'; end if;
   p:=jsonb_build_array(p);
  end if;
  if jsonb_array_length(p) not between 1 and 5000 then raise exception 'Import 1 to 5,000 rows at a time'; end if;
  for q in select * from jsonb_array_elements(p) loop
   insert into public.students(id,register_number,full_name,department_id,semester,class_name,academic_year,email)
    values(case when op='import' then gen_random_uuid() else eid end,upper(trim(q->>'register_number')),trim(q->>'full_name'),(q->>'department_id')::uuid,(q->>'semester')::smallint,trim(q->>'class_name'),trim(q->>'academic_year'),nullif(trim(q->>'email'),''))
    on conflict(id) do update set register_number=excluded.register_number,full_name=excluded.full_name,department_id=excluded.department_id,semester=excluded.semester,class_name=excluded.class_name,academic_year=excluded.academic_year,email=excluded.email;
  end loop;
 elsif op='delete_room' then delete from public.classrooms where id=k;
 elsif op='room' then
  if exists(select 1 from public.exam_rooms r join public.examinations e on r.exam_id=e.id where r.classroom_id=k and (e.status='Published' or not (p->>'status')::boolean))
   or exists(select 1 from public.seating_allocations a where a.classroom_id=k and (a.bench_number>(p->>'number_of_benches')::int or a.seat_position>(p->>'seats_per_bench')::int))
  then raise exception 'This would affect a saved plan. Update that plan first.'; end if;
  insert into public.classrooms(id,building_name,block_name,floor_number,room_number,number_of_benches,seats_per_bench,status)
   values(eid,trim(p->>'building_name'),trim(p->>'block_name'),trim(p->>'floor_number'),trim(p->>'room_number'),(p->>'number_of_benches')::int,(p->>'seats_per_bench')::int,(p->>'status')::boolean)
   on conflict(id) do update set building_name=excluded.building_name,block_name=excluded.block_name,floor_number=excluded.floor_number,room_number=excluded.room_number,number_of_benches=excluded.number_of_benches,seats_per_bench=excluded.seats_per_bench,status=excluded.status;
 elsif op='delete_exam' then delete from public.examinations where id=k;
 elsif op='exam' then
  insert into public.examinations(id,exam_name,exam_type,exam_date,start_time,end_time,semester,academic_year,session,instructions)
   values(eid,trim(p->>'exam_name'),p->>'exam_type',(p->>'exam_date')::date,(p->>'start_time')::time,(p->>'end_time')::time,array(select value::smallint from jsonb_array_elements_text(p->'semester')),trim(p->>'academic_year'),trim(p->>'session'),coalesce(p->>'instructions',''))
   on conflict(id) do update set exam_name=excluded.exam_name,exam_type=excluded.exam_type,exam_date=excluded.exam_date,start_time=excluded.start_time,end_time=excluded.end_time,semester=excluded.semester,academic_year=excluded.academic_year,session=excluded.session,instructions=excluded.instructions;
  insert into public.exam_settings(exam_id) values(eid) on conflict(exam_id) do nothing;
  delete from public.exam_departments where exam_id=eid;
  insert into public.exam_departments(exam_id,department_id) select eid,value::uuid from jsonb_array_elements_text(p->'departments');
  if not found then raise exception 'Choose a department'; end if;
  if exists(select 1 from public.exam_students es join public.students s on s.id=es.student_id join public.examinations e on e.id=es.exam_id where es.exam_id=eid and
   (not s.semester=any(e.semester) or not exists(select 1 from public.exam_departments d where d.exam_id=eid and d.department_id=s.department_id)))
   then raise exception 'Remove excluded students from the saved plan first'; end if;
 elsif op='plan' and x.status='Draft' then
  update public.exam_settings set allocation_mode=p->>'mode' where exam_id=k;
  delete from public.exam_students where exam_id=k;
  delete from public.exam_rooms where exam_id=k;
  insert into public.exam_rooms select k,value::uuid from jsonb_array_elements_text(p->'rooms');
  if exists(select 1 from public.exam_rooms r join public.classrooms c on c.id=r.classroom_id where r.exam_id=k and not c.status) then raise exception 'Room is disabled'; end if;
  insert into public.exam_students(exam_id,student_id) select k,value::uuid from jsonb_array_elements_text(p->'students');
  if exists(select 1 from public.exam_students es join public.students s on s.id=es.student_id where es.exam_id=k and
   (not s.semester=any(x.semester) or not exists(select 1 from public.exam_departments d where d.exam_id=k and d.department_id=s.department_id))) then raise exception 'Ineligible student'; end if;
  insert into public.seating_allocations(exam_id,student_id,classroom_id,bench_number,seat_position,allocation_type)
   select k,a.student_id,a.classroom_id,a.bench_number,a.seat_position,a.allocation_type from jsonb_to_recordset(p->'seats') a(student_id uuid,classroom_id uuid,bench_number int,seat_position int,allocation_type text);
 elsif op='publish' and x.status='Draft' then
  if not exists(select 1 from public.seating_allocations where exam_id=k) or exists(select 1 from public.exam_students s where s.exam_id=k and not exists(select 1 from public.seating_allocations a where a.exam_id=k and a.student_id=s.student_id))
   then raise exception 'Assign every selected student before publishing'; end if;
  if exists(select 1 from public.examinations e where e.status='Published' and e.exam_date=x.exam_date and e.start_time<x.end_time and e.end_time>x.start_time and (
    exists(select 1 from public.exam_rooms a join public.exam_rooms b using(classroom_id) where a.exam_id=k and b.exam_id=e.id)
    or exists(select 1 from public.exam_students a join public.exam_students b using(student_id) where a.exam_id=k and b.exam_id=e.id)))
   then raise exception 'Another published exam uses these rooms or students at the same time'; end if;
  update public.examinations set status='Published',published_at=now() where id=k;
 elsif op='unpublish' and x.status='Published' then update public.examinations set status='Draft',published_at=null where id=k;
 elsif op='complete' and x.status='Published' then
  update public.exam_settings set archive=seat_private.plan(k)||jsonb_build_object(
    'archiveStudents',(select jsonb_agg(to_jsonb(s)-'email') from public.students s join public.exam_students es on es.student_id=s.id where es.exam_id=k),
    'archiveRooms',(select jsonb_agg(r) from public.classrooms r join public.exam_rooms er on er.classroom_id=r.id where er.exam_id=k),
    'archiveDepartments',(select jsonb_agg(d) from public.departments d join public.exam_departments ed on ed.department_id=d.id where ed.exam_id=k)) where exam_id=k;
  update public.examinations set status='Completed' where id=k;
  delete from public.exam_rooms where exam_id=k;
  delete from public.exam_students where exam_id=k;
  delete from public.exam_departments where exam_id=k;
 else raise exception 'Invalid operation or examination status'; end if;
exception when unique_violation then raise exception 'Duplicate code, name, register number, room or seat. No changes were saved.';
when foreign_key_violation then raise exception 'A linked record is missing or still in use. Check saved seating plans.';
when check_violation or not_null_violation then raise exception 'Check the required fields, lengths, semester, times and capacity.';
end $$;

-- Public RPCs return only the published schedule and the one matching allocation.
create function seat_private.portal() returns jsonb language sql stable security definer set search_path='' as $$
select jsonb_build_object('college',(select college from public.institution),'exams',coalesce((select jsonb_agg(jsonb_build_object(
'id',id,'exam_name',exam_name,'exam_type',exam_type,'exam_date',exam_date,'session',session,'start_time',start_time,'end_time',end_time,'semester',semester,'instructions',instructions,
'department_names',(select jsonb_agg(department_name order by department_name) from public.departments d join public.exam_departments ed on ed.department_id=d.id where ed.exam_id=e.id))
order by exam_date,start_time) from public.examinations e where status='Published'),'[]'))
$$;

create function seat_private.lookup(exam uuid, term text, pick uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 q text:=lower(trim(term)); remote text:=coalesce(nullif(current_setting('request.headers',true),'')::json->>'cf-connecting-ip',nullif(current_setting('request.headers',true),'')::json->>'x-real-ip',split_part(nullif(current_setting('request.headers',true),'')::json->>'x-forwarded-for',',',1),'unknown');
 n int; matches jsonb; result jsonb; exact_reg boolean;
begin
 if length(q) not between 1 and 100 then return '{}'::jsonb; end if;
 insert into seat_private.lookups(fingerprint,period,hits) values(md5(remote||current_date),date_trunc('minute',now()),1)
 on conflict(fingerprint) do update set hits=case when lookups.period=excluded.period then lookups.hits+1 else 1 end,period=excluded.period returning hits into n;
 if n>30 then return jsonb_build_object('slow',true); end if;
 if random()<0.02 then delete from seat_private.lookups where period<now()-interval '2 hours'; end if;
 if not exists(select 1 from public.examinations where id=exam and status='Published') then return '{}'; end if;
 select exists(select 1 from public.students s join public.seating_allocations a on a.student_id=s.id where a.exam_id=exam and s.register_number=upper(q)) into exact_reg;
 if not exact_reg and pick is null then
  select jsonb_agg(jsonb_build_object('pick',a.id,'full_name',s.full_name,'register_number','••••'||right(s.register_number,least(4,length(s.register_number)/2)),'department_name',d.department_name,'semester',s.semester))
   into matches from public.students s join public.seating_allocations a on a.student_id=s.id join public.departments d on d.id=s.department_id
   where a.exam_id=exam and lower(s.full_name)=q;
  if jsonb_array_length(matches)>1 then return jsonb_build_object('matches',matches); end if;
 end if;
 select jsonb_build_object('full_name',s.full_name,'register_number',case when exact_reg then s.register_number else '••••'||right(s.register_number,least(4,length(s.register_number)/2)) end,
 'department_name',d.department_name,'semester',s.semester,'building_name',c.building_name,'block_name',c.block_name,'floor_number',c.floor_number,
 'room_number',c.room_number,'bench_number',a.bench_number,'seat_position',a.seat_position,'seats_per_bench',c.seats_per_bench)
 into result from public.students s join public.seating_allocations a on a.student_id=s.id join public.departments d on d.id=s.department_id join public.classrooms c on c.id=a.classroom_id
 where a.exam_id=exam and (pick is null or a.id=pick) and ((exact_reg and s.register_number=upper(q)) or (not exact_reg and lower(s.full_name)=q));
 return coalesce(result,'{}');
end $$;

-- Only the activation Edge Function can exchange an unexpired setup code.
create function public.reserve_activation(hash_value text) returns boolean language plpgsql set search_path='' as $$
begin
 update seat_private.activation set reserved_at=clock_timestamp() where digest=hash_value and expires_at>now()
  and (reserved_at is null or reserved_at<now()-interval '30 seconds') and not exists(select 1 from public.admins);
 return found;
end $$;
create function public.finish_activation(hash_value text, account uuid, address text) returns void language plpgsql set search_path='' as $$
begin
 delete from seat_private.activation where digest=hash_value and reserved_at is not null and not exists(select 1 from public.admins);
 if not found then raise exception 'Setup has already finished'; end if;
 insert into public.admins(id,email) values(account,address);
end $$;
revoke execute on function public.reserve_activation(text),public.finish_activation(text,uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_activation(text),public.finish_activation(text,uuid,text) to service_role;
grant usage on schema seat_private to service_role,anon,authenticated;
grant select,update,delete on seat_private.activation to service_role;
grant select,insert on public.admins to service_role;
create function public.admin_data() returns jsonb language sql set search_path='' as $$select seat_private.admin_data()$$;
create function public.manage(op text,p jsonb,version bigint) returns void language sql set search_path='' as $$select seat_private.change(op,p,version)$$;
create function public.portal() returns jsonb language sql stable set search_path='' as $$select seat_private.portal()$$;
create function public.lookup(exam uuid,term text,pick uuid default null) returns jsonb language sql set search_path='' as $$select seat_private.lookup(exam,term,pick)$$;
revoke execute on all functions in schema seat_private from public,anon,authenticated;
revoke execute on function public.admin_data(),public.manage(text,jsonb,bigint),public.portal(),public.lookup(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.admin_data(),public.manage(text,jsonb,bigint),seat_private.admin_data(),seat_private.change(text,jsonb,bigint) to authenticated;
grant execute on function public.portal(),public.lookup(uuid,text,uuid),seat_private.portal(),seat_private.lookup(uuid,text,uuid) to anon,authenticated;
