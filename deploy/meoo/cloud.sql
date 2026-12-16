begin;
create table public.fleet_records (
  kind text not null, ref text not null, value jsonb not null,
  rev bigint generated always as identity unique, primary key(kind,ref)
);
create table public.fleet_photos (id text primary key, bytes text not null);
alter table public.fleet_records enable row level security;
alter table public.fleet_photos enable row level security;
revoke all on public.fleet_records, public.fleet_photos from public,anon,authenticated;
grant select,insert,update on public.fleet_records,public.fleet_photos to service_role;
grant usage on sequence public.fleet_records_rev_seq to service_role;
create unique index one_plan_request on public.fleet_records ((value->>'visitor'),(value->>'request_key')) where kind='plans';
create unique index one_lead_request on public.fleet_records ((value->>'request_key')) where kind='leads';
create unique index one_wechat_notice on public.fleet_records ((value->>'lead_id')) where kind='wpush_notifications';
create function public.fleet_commit(batch jsonb) returns jsonb
language plpgsql security invoker set search_path=pg_catalog,public as $$
declare r jsonb; v bigint; result jsonb := '[]'::jsonb;
begin
  -- Serialize assigns a consistent ordering of revisions across instances.
  perform pg_advisory_xact_lock(5394871201);
  for r in select * from jsonb_array_elements(batch) loop
    if r->>'kind'='vehicle_photos' then
      insert into public.fleet_photos(id,bytes) values(r->'value'->>'id',r->>'blob') on conflict do nothing;
    end if;
    if (r->>'prev')::bigint=0 then
      insert into public.fleet_records(kind,ref,value)
        values (r->>'kind',r->>'ref',r->'value') returning rev into v;
    else
      update public.fleet_records set value=r->'value', rev=default
        where kind=r->>'kind' and ref=r->>'ref' and rev=(r->>'prev')::bigint returning rev into v;
      if not found then raise sqlstate 'PT409' using message='Concurrent update'; end if;
    end if;
    result:=result||jsonb_build_array(v);
  end loop;
  return result;
end;
$$;
revoke all on function public.fleet_commit(jsonb) from public,anon,authenticated;
grant execute on function public.fleet_commit(jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
