create table if not exists private.admin_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create table if not exists private.admin_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 2000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  created_by uuid not null
);
create table if not exists private.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  action text not null,
  target text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table private.admin_settings enable row level security;
alter table private.admin_announcements enable row level security;
alter table private.admin_audit_log enable row level security;
revoke all on private.admin_settings, private.admin_announcements, private.admin_audit_log from anon, authenticated, public;
grant all on private.admin_settings, private.admin_announcements, private.admin_audit_log to service_role;
grant usage, select on sequence private.admin_audit_log_id_seq to service_role;

create or replace function public.perepyk_admin_action(p_actor uuid, p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb; v_key text; v_value jsonb; v_id uuid; v_title text; v_body text; v_active boolean;
begin
  if p_actor is null or not exists (select 1 from private.admin_allowlist where user_id = p_actor) then
    raise exception 'admin access denied' using errcode = '42501';
  end if;
  if p_action = 'overview' then
    select jsonb_build_object('admin_verified',true,'players_available',false,'players_note','Игровые профили пока не синхронизируются с облаком.','settings_count',(select count(*) from private.admin_settings),'active_announcements',(select count(*) from private.admin_announcements where is_active and (expires_at is null or expires_at > now())),'recent_actions',(select count(*) from private.admin_audit_log where created_at > now()-interval '24 hours'),'database_time',now()) into v_result;
    insert into private.admin_audit_log(actor_id,action,details) values(p_actor,'dashboard.open','{}'::jsonb); return v_result;
  elsif p_action = 'get_settings' then
    select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into v_result from private.admin_settings; return v_result;
  elsif p_action = 'save_setting' then
    v_key := p_payload->>'key'; v_value := p_payload->'value';
    if v_key not in ('maintenance_mode','global_notice','economy_multiplier','max_market_price_percent') or v_value is null then raise exception 'invalid setting'; end if;
    if v_key='maintenance_mode' and jsonb_typeof(v_value)<>'boolean' then raise exception 'invalid value'; end if;
    if v_key='global_notice' and (jsonb_typeof(v_value)<>'string' or length(v_value #>> '{}')>500) then raise exception 'invalid value'; end if;
    if v_key='economy_multiplier' and (jsonb_typeof(v_value)<>'number' or (v_value #>> '{}')::numeric<0.1 or (v_value #>> '{}')::numeric>5) then raise exception 'invalid value'; end if;
    if v_key='max_market_price_percent' and (jsonb_typeof(v_value)<>'number' or (v_value #>> '{}')::numeric<100 or (v_value #>> '{}')::numeric>1000) then raise exception 'invalid value'; end if;
    insert into private.admin_settings(key,value,updated_by) values(v_key,v_value,p_actor) on conflict(key) do update set value=excluded.value,updated_at=now(),updated_by=p_actor;
    insert into private.admin_audit_log(actor_id,action,target,details) values(p_actor,'setting.update',v_key,jsonb_build_object('value',v_value));
    return jsonb_build_object('ok',true,'key',v_key,'value',v_value);
  elsif p_action='list_announcements' then
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',title,'body',body,'is_active',is_active,'created_at',created_at,'expires_at',expires_at) order by created_at desc),'[]'::jsonb) into v_result from private.admin_announcements; return v_result;
  elsif p_action='create_announcement' then
    v_title:=trim(coalesce(p_payload->>'title','')); v_body:=trim(coalesce(p_payload->>'body',''));
    if length(v_title) not between 1 and 120 or length(v_body) not between 1 and 2000 then raise exception 'invalid announcement'; end if;
    insert into private.admin_announcements(title,body,created_by) values(v_title,v_body,p_actor) returning id into v_id;
    insert into private.admin_audit_log(actor_id,action,target,details) values(p_actor,'announcement.create',v_id::text,jsonb_build_object('title',v_title)); return jsonb_build_object('ok',true,'id',v_id);
  elsif p_action='toggle_announcement' then
    v_id:=(p_payload->>'id')::uuid; v_active:=(p_payload->>'is_active')::boolean;
    update private.admin_announcements set is_active=v_active where id=v_id; if not found then raise exception 'announcement not found'; end if;
    insert into private.admin_audit_log(actor_id,action,target,details) values(p_actor,'announcement.toggle',v_id::text,jsonb_build_object('is_active',v_active)); return jsonb_build_object('ok',true);
  elsif p_action='delete_announcement' then
    v_id:=(p_payload->>'id')::uuid; delete from private.admin_announcements where id=v_id; if not found then raise exception 'announcement not found'; end if;
    insert into private.admin_audit_log(actor_id,action,target) values(p_actor,'announcement.delete',v_id::text); return jsonb_build_object('ok',true);
  elsif p_action='audit_logs' then
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'action',action,'target',target,'details',details,'created_at',created_at) order by created_at desc),'[]'::jsonb) into v_result from (select * from private.admin_audit_log order by created_at desc limit 100) q; return v_result;
  else raise exception 'unsupported admin action';
  end if;
end; $$;
revoke all on function public.perepyk_admin_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.perepyk_admin_action(uuid,text,jsonb) to service_role;
