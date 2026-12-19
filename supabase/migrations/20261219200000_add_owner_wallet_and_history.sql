create table private.admin_wallets (
  user_id uuid primary key references private.admin_allowlist(user_id) on delete cascade,
  balance bigint not null check (balance >= 0 and balance <= 1000000000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table private.admin_wallet_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references private.admin_allowlist(user_id) on delete cascade,
  actor_id uuid not null,
  operation text not null check (operation in ('initialise','credit','debit','set','game_sync')),
  amount bigint not null,
  balance_after bigint not null check (balance_after >= 0),
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table private.admin_wallets enable row level security;
alter table private.admin_wallet_transactions enable row level security;
revoke all on private.admin_wallets, private.admin_wallet_transactions from public, anon, authenticated;
grant all on private.admin_wallets, private.admin_wallet_transactions to service_role;
grant usage, select on sequence private.admin_wallet_transactions_id_seq to service_role;

create or replace function public.perepyk_admin_action(p_actor uuid, p_action text, p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_result jsonb; v_key text; v_value jsonb; v_id uuid; v_title text; v_body text; v_active boolean;
 v_balance bigint; v_amount bigint; v_new_balance bigint; v_mode text; v_note text;
begin
 if p_actor is null or not exists (select 1 from private.admin_allowlist where user_id = p_actor) then
  raise exception 'admin access denied' using errcode = '42501';
 end if;
 if p_action='wallet_get' then
  v_amount:=coalesce((p_payload->>'initial_balance')::bigint,30000);
  if v_amount<0 or v_amount>1000000000000 then raise exception 'invalid initial balance'; end if;
  insert into private.admin_wallets(user_id,balance) values(p_actor,v_amount) on conflict(user_id) do nothing;
  select balance into v_balance from private.admin_wallets where user_id=p_actor;
  if not exists(select 1 from private.admin_wallet_transactions where user_id=p_actor) then
   insert into private.admin_wallet_transactions(user_id,actor_id,operation,amount,balance_after,note)
   values(p_actor,p_actor,'initialise',v_balance,v_balance,'Первичная инициализация личного игрового счёта');
  end if;
  return jsonb_build_object('balance',v_balance,'currency','₽');
 elsif p_action='wallet_sync' then
  v_amount:=(p_payload->>'balance')::bigint;
  if v_amount<0 or v_amount>1000000000000 then raise exception 'invalid balance'; end if;
  insert into private.admin_wallets(user_id,balance) values(p_actor,v_amount)
  on conflict(user_id) do update set balance=excluded.balance,updated_at=now()
  where private.admin_wallets.balance<>excluded.balance;
  select balance into v_balance from private.admin_wallets where user_id=p_actor;
  if v_balance<>v_amount then raise exception 'wallet sync conflict'; end if;
  return jsonb_build_object('balance',v_balance,'currency','₽');
 elsif p_action='wallet_adjust' then
  v_mode:=p_payload->>'mode'; v_note:=left(trim(coalesce(p_payload->>'note','')),200);
  v_amount:=(p_payload->>'amount')::bigint;
  if v_amount<0 or v_amount>1000000000000 then raise exception 'invalid amount'; end if;
  select balance into v_balance from private.admin_wallets where user_id=p_actor for update;
  if not found then raise exception 'wallet not initialised'; end if;
  if v_mode='credit' then v_new_balance:=v_balance+v_amount;
  elsif v_mode='debit' then v_new_balance:=v_balance-v_amount;
  elsif v_mode='set' then v_new_balance:=v_amount;
  else raise exception 'invalid wallet operation'; end if;
  if v_new_balance<0 or v_new_balance>1000000000000 then raise exception 'balance out of range'; end if;
  update private.admin_wallets set balance=v_new_balance,updated_at=now() where user_id=p_actor;
  insert into private.admin_wallet_transactions(user_id,actor_id,operation,amount,balance_after,note)
  values(p_actor,p_actor,v_mode,case when v_mode='debit' then -v_amount else v_amount end,v_new_balance,v_note);
  insert into private.admin_audit_log(actor_id,action,target,details)
  values(p_actor,'wallet.'||v_mode,p_actor::text,jsonb_build_object('amount',v_amount,'balance_after',v_new_balance,'note',v_note));
  return jsonb_build_object('balance',v_new_balance,'currency','₽');
 elsif p_action='wallet_history' then
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'operation',operation,'amount',amount,'balance_after',balance_after,'note',note,'created_at',created_at) order by created_at desc),'[]'::jsonb)
  into v_result from (select * from private.admin_wallet_transactions where user_id=p_actor order by created_at desc limit 100) q;
  return v_result;
 elsif p_action='overview' then
  select jsonb_build_object('admin_verified',true,'players_available',false,'players_note','Игровые профили пока не синхронизируются с облаком.','settings_count',(select count(*) from private.admin_settings),'active_announcements',(select count(*) from private.admin_announcements where is_active and (expires_at is null or expires_at>now())),'recent_actions',(select count(*) from private.admin_audit_log where created_at>now()-interval '24 hours'),'database_time',now()) into v_result;
  insert into private.admin_audit_log(actor_id,action,details) values(p_actor,'dashboard.open','{}'::jsonb); return v_result;
 elsif p_action='get_settings' then
  select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into v_result from private.admin_settings; return v_result;
 elsif p_action='save_setting' then
  v_key:=p_payload->>'key'; v_value:=p_payload->'value';
  if v_key not in ('maintenance_mode','global_notice','economy_multiplier','max_market_price_percent') or v_value is null then raise exception 'invalid setting'; end if;
  if v_key='maintenance_mode' and jsonb_typeof(v_value)<>'boolean' then raise exception 'invalid value'; end if;
  if v_key='global_notice' and (jsonb_typeof(v_value)<>'string' or length(v_value#>>'{}')>500) then raise exception 'invalid value'; end if;
  if v_key='economy_multiplier' and (jsonb_typeof(v_value)<>'number' or (v_value#>>'{}')::numeric<0.1 or (v_value#>>'{}')::numeric>5) then raise exception 'invalid value'; end if;
  if v_key='max_market_price_percent' and (jsonb_typeof(v_value)<>'number' or (v_value#>>'{}')::numeric<100 or (v_value#>>'{}')::numeric>1000) then raise exception 'invalid value'; end if;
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
