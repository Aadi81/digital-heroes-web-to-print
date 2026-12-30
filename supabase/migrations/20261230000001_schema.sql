-- ============================================================================
-- SIXFOLD WEB-TO-PRINT - schema, security and workflow rules
-- ----------------------------------------------------------------------------
-- Design principles
--   * Money is stored as integer pence. VAT rate is stored on each order.
--   * One product row models many variants: sizes, materials and options are
--     parameters (products.params), never separate SKUs.
--   * Customers get SELECT only, filtered by Row Level Security. Every write
--     goes through the server, which uses the secret key after its own checks.
--   * The two rules that must never break live in the database as triggers:
--       1. no print file can exist for a proof that is not approved
--       2. no order can enter production unpaid or with an unapproved item
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- Types -----------------------------------------------------------
create type public.user_role       as enum ('customer', 'admin');
create type public.order_stage     as enum ('quote', 'order', 'artwork', 'proof', 'production', 'completed');
create type public.payment_status  as enum ('unpaid', 'paid', 'refunded');
create type public.proof_status    as enum ('pending', 'changes_requested', 'approved', 'superseded');
create type public.design_kind     as enum ('designer', 'upload');

-- ---------- Identity --------------------------------------------------------
-- profiles: one row per auth user. role drives every permission check.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  phone       text not null default '',
  role        public.user_role not null default 'customer',
  suspended   boolean not null default false,
  created_at  timestamptz not null default now()
);

-- accounts: who owns designs and orders. Each signup gets a personal account;
-- a company is the same table with more than one member (corporate-ready).
create table public.accounts (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  kind             text not null default 'personal' check (kind in ('personal', 'business')),
  vat_number       text not null default '',
  address          jsonb not null default '{}'::jsonb,  -- {line1,line2,city,postcode,country}
  xero_contact_id  text,                                 -- filled when the Xero API is switched on
  created_at       timestamptz not null default now()
);

create table public.account_members (
  account_id  uuid not null references public.accounts (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        text not null default 'owner' check (role in ('owner', 'buyer')),
  primary key (account_id, user_id)
);
create index account_members_user_idx on public.account_members (user_id);

-- ---------- Catalogue -------------------------------------------------------
create table public.divisions (
  slug        text primary key,
  name        text not null,
  blurb       text not null default '',
  sort        int  not null default 0,
  active      boolean not null default true
);

-- products.params (validated in src/lib/catalogue.ts):
--   size {min_w,max_w,min_h,max_h,step,presets[]}, shapes[], materials[], options[],
--   bleed_mm, safe_mm, dpi, colour_mode, mockup, min_font_pt, max_font_pt, variable_data
create table public.products (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  division_slug text not null references public.divisions (slug),
  name          text not null,
  file_code     text not null check (file_code ~ '^[A-Za-z0-9]+$'), -- used in print file names
  blurb         text not null default '',
  params        jsonb not null,
  active        boolean not null default true,
  sort          int not null default 0,
  account_code  text not null default '200',  -- Xero sales ledger code
  updated_at    timestamptz not null default now()
);

-- price_rules: unit = base + area x rate, then multiplied by material and options.
create table public.price_rules (
  product_id      uuid primary key references public.products (id) on delete cascade,
  setup_pence     int not null default 0 check (setup_pence >= 0),
  base_pence      numeric(10,3) not null check (base_pence >= 0),
  per_cm2_pence   numeric(10,4) not null default 0 check (per_cm2_pence >= 0),
  min_qty         int not null default 1 check (min_qty >= 1),
  max_qty         int not null default 100000
);

create table public.volume_tiers (
  product_id   uuid not null references public.products (id) on delete cascade,
  min_qty      int  not null check (min_qty > 1),
  discount_pct numeric(5,2) not null check (discount_pct > 0 and discount_pct < 100),
  primary key (product_id, min_qty)
);

-- templates.doc positions are fractions of the print area, so one template fits every size.
create table public.templates (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  name        text not null,
  doc         jsonb not null,
  active      boolean not null default true,
  sort        int not null default 0
);

create table public.gallery_items (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products (id) on delete cascade,
  title       text not null,
  caption     text not null default '',
  config      jsonb not null,
  doc         jsonb not null,
  sort        int not null default 0
);

-- ---------- Designs and basket ----------------------------------------------
create table public.designs (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references public.accounts (id) on delete cascade,
  created_by  uuid not null references public.profiles (id) on delete cascade,
  product_id  uuid not null references public.products (id),
  name        text not null,
  kind        public.design_kind not null default 'designer',
  config      jsonb not null,                     -- {w,h,shape,material,options}
  doc         jsonb not null,                     -- artwork, all measurements in mm
  rows        jsonb not null default '[]'::jsonb, -- CSV variable data, one object per row
  score       int not null default 0,             -- print readiness, 0-100
  checks      jsonb not null default '[]'::jsonb, -- preflight results behind the score
  approved_at timestamptz,                        -- set when a proof of it is approved
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index designs_account_idx on public.designs (account_id, updated_at desc);

create table public.cart_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  design_id   uuid not null references public.designs (id) on delete cascade,
  quantity    int not null check (quantity > 0),
  created_at  timestamptz not null default now()
);
create index cart_items_user_idx on public.cart_items (user_id);

-- ---------- Orders ----------------------------------------------------------
create sequence public.order_number_seq start 10001;

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  order_no        text not null unique default ('SF-' || nextval('public.order_number_seq')),
  account_id      uuid not null references public.accounts (id),
  user_id         uuid not null references public.profiles (id),
  stage           public.order_stage not null default 'quote',
  payment_status  public.payment_status not null default 'unpaid',
  currency        text not null default 'GBP',
  vat_rate        numeric(5,4) not null default 0.2,
  net_pence       int not null check (net_pence >= 0),
  vat_pence       int not null check (vat_pence >= 0),
  gross_pence     int not null check (gross_pence >= 0),
  contact         jsonb not null,                 -- snapshot: name, email, phone, vat_number
  address         jsonb not null,                 -- snapshot: delivery and invoice address
  notes           text not null default '',
  preapproved     boolean not null default false, -- customer approved proof v1 at checkout
  reordered_from  uuid references public.orders (id),
  xero_invoice_id text,
  created_at      timestamptz not null default now(),
  paid_at         timestamptz,
  completed_at    timestamptz,
  archived_at     timestamptz,
  constraint totals_add_up check (net_pence + vat_pence = gross_pence)
);
create index orders_account_idx on public.orders (account_id, created_at desc);
create index orders_stage_idx   on public.orders (stage, created_at desc);

create table public.order_items (
  id                 uuid primary key default gen_random_uuid(),
  order_id           uuid not null references public.orders (id) on delete cascade,
  line_no            int not null,
  product_id         uuid not null references public.products (id),
  division_slug      text not null,
  design_id          uuid references public.designs (id) on delete set null,
  product            jsonb not null,  -- snapshot of the product at order time (name, code, params)
  name               text not null,
  kind               public.design_kind not null,
  config             jsonb not null,
  doc                jsonb not null,
  rows               jsonb not null default '[]'::jsonb,
  quantity           int not null check (quantity > 0),
  unit_net_pence     numeric(12,4) not null,
  discount_pct       numeric(5,2) not null default 0,
  setup_pence        int not null default 0,
  net_pence          int not null,
  vat_pence          int not null,
  gross_pence        int not null,
  account_code       text not null default '200',
  files_unlocked_at  timestamptz,     -- the ready-for-production indicator
  files_expected     int not null default 0,
  unique (order_id, line_no)
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.payments (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders (id) on delete cascade,
  provider     text not null,              -- 'stripe' or 'test'
  provider_ref text not null,
  amount_pence int not null,
  status       text not null,
  created_at   timestamptz not null default now(),
  unique (provider, provider_ref)          -- makes webhook retries harmless
);

-- order_events: the audit trail of the pipeline.
create table public.order_events (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  actor_id    uuid references public.profiles (id) on delete set null,
  actor_name  text not null default 'System',
  stage       public.order_stage not null,
  message     text not null,
  created_at  timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, id);

-- ---------- Proofs ----------------------------------------------------------
create table public.proofs (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders (id) on delete cascade,
  order_item_id  uuid not null references public.order_items (id) on delete cascade,
  version        int not null check (version >= 1),
  status         public.proof_status not null default 'pending',
  kind           public.design_kind not null,
  config         jsonb not null,
  doc            jsonb not null,                       -- frozen artwork for this version
  rows           jsonb not null default '[]'::jsonb,
  images         jsonb not null default '[]'::jsonb,   -- storage paths in the proofs bucket
  checks         jsonb not null default '[]'::jsonb,
  note           text not null default '',
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (order_item_id, version)
);
create index proofs_order_idx on public.proofs (order_id);
-- Only one version per line can ever be the approved one.
create unique index proofs_one_approved_idx on public.proofs (order_item_id) where status = 'approved';

-- proof_events: append-only record of who decided what, on which version, and when.
create table public.proof_events (
  id          bigint generated always as identity primary key,
  proof_id    uuid not null references public.proofs (id) on delete cascade,
  order_id    uuid not null references public.orders (id) on delete cascade,
  version     int not null,
  action      text not null check (action in ('issued', 'approved', 'changes_requested')),
  actor_id    uuid references public.profiles (id) on delete set null,
  actor_name  text not null,
  comment     text not null default '',
  created_at  timestamptz not null default now()
);
create index proof_events_order_idx on public.proof_events (order_id, id);

-- ---------- Production files ------------------------------------------------
-- Never readable by customers: there is no customer policy on this table or its bucket.
create table public.print_files (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders (id) on delete cascade,
  order_item_id  uuid not null references public.order_items (id) on delete cascade,
  proof_id       uuid not null references public.proofs (id) on delete cascade,
  row_index      int not null default 0,       -- 0 = static artwork, 1..n = CSV row
  format         text not null check (format in ('pdf', 'png')),
  filename       text not null,                -- OrderID_ProductType_Date_Output
  path           text not null,                -- orders/<OrderID>/<filename>
  bytes          int not null,
  dpi            int not null,
  sha256         text not null,
  created_at     timestamptz not null default now(),
  unique (order_item_id, row_index, format)
);
create index print_files_order_idx on public.print_files (order_id);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid references public.orders (id) on delete cascade,
  recipient   text not null,
  kind        text not null,
  subject     text not null,
  body        text not null,
  status      text not null default 'logged' check (status in ('sent', 'logged', 'failed')),
  error       text,
  created_at  timestamptz not null default now()
);

-- ============================================================================
-- WORKFLOW RULES
-- ============================================================================

-- New auth user -> profile + personal account.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1));
  v_account uuid;
begin
  insert into public.profiles (id, email, full_name) values (new.id, new.email, v_name);
  insert into public.accounts (name) values (v_name) returning id into v_account;
  insert into public.account_members (account_id, user_id) values (v_account, new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- RULE 1: print files exist only for an approved proof.
create function public.enforce_approval_gate() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.proofs p
                 where p.id = new.proof_id and p.order_item_id = new.order_item_id and p.status = 'approved') then
    raise exception 'APPROVAL_GATE: print files stay locked until the proof is approved';
  end if;
  return new;
end $$;
create trigger print_files_gate before insert or update on public.print_files
  for each row execute function public.enforce_approval_gate();

-- RULE 2: production needs payment and every line approved.
create function public.enforce_production_gate() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.stage in ('production', 'completed') and new.stage is distinct from old.stage then
    if new.payment_status <> 'paid' then
      raise exception 'PRODUCTION_GATE: the order is not paid';
    end if;
    if exists (select 1 from public.order_items i where i.order_id = new.id and i.files_unlocked_at is null) then
      raise exception 'PRODUCTION_GATE: every line needs an approved proof first';
    end if;
  end if;
  return new;
end $$;
create trigger orders_production_gate before update on public.orders
  for each row execute function public.enforce_production_gate();

-- The approval log cannot be rewritten.
create function public.forbid_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.actor_id is distinct from old.actor_id and new.actor_id is null
     and (to_jsonb(new) - 'actor_id') = (to_jsonb(old) - 'actor_id') then
    return new; -- allows ON DELETE SET NULL when a user is removed; the name stays on record
  end if;
  raise exception 'Approval log entries are append-only';
end $$;
create trigger proof_events_append_only before update on public.proof_events
  for each row execute function public.forbid_update();

-- Creates order + lines + first event in one transaction.
create function public.place_order(p_order jsonb, p_items jsonb, p_actor_name text)
returns public.orders language plpgsql security definer set search_path = '' as $$
declare v_order public.orders; v_item jsonb; v_line int := 0;
begin
  insert into public.orders (account_id, user_id, vat_rate, net_pence, vat_pence, gross_pence,
                             contact, address, notes, preapproved, reordered_from)
  values ((p_order ->> 'account_id')::uuid, (p_order ->> 'user_id')::uuid, (p_order ->> 'vat_rate')::numeric,
          (p_order ->> 'net_pence')::int, (p_order ->> 'vat_pence')::int, (p_order ->> 'gross_pence')::int,
          p_order -> 'contact', p_order -> 'address', coalesce(p_order ->> 'notes', ''),
          coalesce((p_order ->> 'preapproved')::boolean, false), (p_order ->> 'reordered_from')::uuid)
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_line := v_line + 1;
    insert into public.order_items (order_id, line_no, product_id, division_slug, design_id, product, name, kind,
      config, doc, rows, quantity, unit_net_pence, discount_pct, setup_pence, net_pence, vat_pence, gross_pence,
      account_code, files_expected)
    values (v_order.id, v_line, (v_item ->> 'product_id')::uuid, v_item ->> 'division_slug',
      (v_item ->> 'design_id')::uuid, v_item -> 'product', v_item ->> 'name', (v_item ->> 'kind')::public.design_kind,
      v_item -> 'config', v_item -> 'doc', coalesce(v_item -> 'rows', '[]'::jsonb), (v_item ->> 'quantity')::int,
      (v_item ->> 'unit_net_pence')::numeric, (v_item ->> 'discount_pct')::numeric, (v_item ->> 'setup_pence')::int,
      (v_item ->> 'net_pence')::int, (v_item ->> 'vat_pence')::int, (v_item ->> 'gross_pence')::int,
      v_item ->> 'account_code', (v_item ->> 'files_expected')::int);
  end loop;
  if v_line = 0 then raise exception 'An order needs at least one line'; end if;

  insert into public.order_events (order_id, actor_id, actor_name, stage, message)
  values (v_order.id, v_order.user_id, p_actor_name, 'quote', 'Price locked, waiting for payment');
  return v_order;
end $$;

-- Marks an order paid exactly once. Returns true only for the call that did it.
create function public.mark_order_paid(p_order uuid, p_provider text, p_ref text, p_amount int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.payment_status = 'paid' then return false; end if;
  if v_order.gross_pence <> p_amount then raise exception 'Payment amount does not match the order total'; end if;

  insert into public.payments (order_id, provider, provider_ref, amount_pence, status)
  values (p_order, p_provider, p_ref, p_amount, 'paid');
  update public.orders set payment_status = 'paid', paid_at = now(), stage = 'order' where id = p_order;
  insert into public.order_events (order_id, actor_name, stage, message)
  values (p_order, 'System', 'order', 'Payment received');
  return true;
end $$;

-- Issues the next proof version for a line and retires the previous one.
create function public.issue_proof(p_item uuid, p_actor uuid, p_actor_name text, p_kind text, p_config jsonb,
                                   p_doc jsonb, p_rows jsonb, p_images jsonb, p_checks jsonb, p_note text)
returns public.proofs language plpgsql security definer set search_path = '' as $$
declare v_item public.order_items; v_proof public.proofs; v_version int; v_paid public.payment_status;
begin
  select * into v_item from public.order_items where id = p_item for update;
  if not found then raise exception 'Order line not found'; end if;
  select payment_status into v_paid from public.orders where id = v_item.order_id;
  if v_paid <> 'paid' then raise exception 'The order is not paid'; end if;
  if exists (select 1 from public.proofs where order_item_id = p_item and status = 'approved') then
    raise exception 'This line already has an approved proof';
  end if;

  select coalesce(max(version), 0) + 1 into v_version from public.proofs where order_item_id = p_item;
  update public.proofs set status = 'superseded' where order_item_id = p_item and status = 'pending';
  insert into public.proofs (order_id, order_item_id, version, kind, config, doc, rows, images, checks, note, created_by)
  values (v_item.order_id, p_item, v_version, p_kind::public.design_kind, p_config, p_doc, p_rows, p_images, p_checks,
          coalesce(p_note, ''), p_actor)
  returning * into v_proof;
  insert into public.proof_events (proof_id, order_id, version, action, actor_id, actor_name, comment)
  values (v_proof.id, v_item.order_id, v_version, 'issued', p_actor, p_actor_name, coalesce(p_note, ''));

  -- The order returns to Proof once no line is still waiting for new artwork.
  if not exists (
    select 1 from public.order_items i where i.order_id = v_item.order_id and not exists (
      select 1 from public.proofs p where p.order_item_id = i.id and p.status in ('pending', 'approved'))
  ) then
    update public.orders set stage = 'proof' where id = v_item.order_id and stage in ('order', 'artwork');
  end if;
  insert into public.order_events (order_id, actor_id, actor_name, stage, message)
  select id, p_actor, p_actor_name, stage, 'Proof v' || v_version || ' issued for line ' || v_item.line_no
  from public.orders where id = v_item.order_id;
  return v_proof;
end $$;

-- Records the customer's decision on the latest version.
create function public.decide_proof(p_proof uuid, p_actor uuid, p_actor_name text, p_approve boolean, p_comment text)
returns public.proofs language plpgsql security definer set search_path = '' as $$
declare v_proof public.proofs; v_line int;
begin
  select * into v_proof from public.proofs where id = p_proof for update;
  if not found then raise exception 'Proof not found'; end if;
  if v_proof.status <> 'pending' then raise exception 'Only the latest pending proof can be decided'; end if;
  select line_no into v_line from public.order_items where id = v_proof.order_item_id;

  update public.proofs set status = case when p_approve then 'approved' else 'changes_requested' end::public.proof_status
  where id = p_proof returning * into v_proof;
  insert into public.proof_events (proof_id, order_id, version, action, actor_id, actor_name, comment)
  values (p_proof, v_proof.order_id, v_proof.version, case when p_approve then 'approved' else 'changes_requested' end,
          p_actor, p_actor_name, coalesce(p_comment, ''));

  if p_approve then
    update public.order_items set files_unlocked_at = now() where id = v_proof.order_item_id;
    update public.designs d set approved_at = now()
      from public.order_items i where i.id = v_proof.order_item_id and d.id = i.design_id;
  else
    update public.orders set stage = 'artwork' where id = v_proof.order_id and stage in ('order', 'proof');
  end if;
  insert into public.order_events (order_id, actor_id, actor_name, stage, message)
  select id, p_actor, p_actor_name, stage,
         case when p_approve then 'Proof v' || v_proof.version || ' approved for line ' || v_line || ', print files unlocked'
              else 'Changes requested on proof v' || v_proof.version || ' for line ' || v_line end
  from public.orders where id = v_proof.order_id;
  return v_proof;
end $$;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
-- security definer helpers avoid recursive policies.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and not suspended)
$$;
create function public.my_account_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select account_id from public.account_members where user_id = (select auth.uid())
$$;
create function public.my_order_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select o.id from public.orders o join public.account_members m on m.account_id = o.account_id
  where m.user_id = (select auth.uid())
$$;

-- Start from nothing, then grant exactly what each role needs.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
grant execute on function public.is_admin(), public.my_account_ids(), public.my_order_ids() to anon, authenticated;
grant select on public.divisions, public.products, public.price_rules, public.volume_tiers,
                public.templates, public.gallery_items to anon, authenticated;
grant select on public.profiles, public.accounts, public.account_members, public.designs, public.cart_items,
                public.orders, public.order_items, public.order_events, public.payments, public.proofs,
                public.proof_events, public.print_files, public.notifications to authenticated;

do $$ declare t text; begin
  foreach t in array array['profiles','accounts','account_members','divisions','products','price_rules','volume_tiers',
    'templates','gallery_items','designs','cart_items','orders','order_items','order_events','payments','proofs',
    'proof_events','print_files','notifications'] loop
    execute format('alter table public.%I enable row level security', t);
    -- Administrators can read everything.
    execute format('create policy "admin reads all" on public.%I for select to authenticated using ((select public.is_admin()))', t);
  end loop;
end $$;

-- Public catalogue
create policy "public reads divisions"  on public.divisions     for select using (active);
create policy "public reads products"   on public.products      for select using (active);
create policy "public reads prices"     on public.price_rules   for select using (true);
create policy "public reads tiers"      on public.volume_tiers  for select using (true);
create policy "public reads templates"  on public.templates     for select using (active);
create policy "public reads gallery"    on public.gallery_items for select using (true);

-- Customers read their own rows. print_files and notifications have no customer policy on purpose.
create policy "own profile"      on public.profiles        for select to authenticated using (id = (select auth.uid()));
create policy "own accounts"     on public.accounts        for select to authenticated using (id in (select public.my_account_ids()));
create policy "own memberships"  on public.account_members for select to authenticated using (user_id = (select auth.uid()));
create policy "own designs"      on public.designs         for select to authenticated using (account_id in (select public.my_account_ids()));
create policy "own basket"       on public.cart_items      for select to authenticated using (user_id = (select auth.uid()));
create policy "own orders"       on public.orders          for select to authenticated using (account_id in (select public.my_account_ids()));
create policy "own order lines"  on public.order_items     for select to authenticated using (order_id in (select public.my_order_ids()));
create policy "own order events" on public.order_events    for select to authenticated using (order_id in (select public.my_order_ids()));
create policy "own payments"     on public.payments        for select to authenticated using (order_id in (select public.my_order_ids()));
create policy "own proofs"       on public.proofs          for select to authenticated using (order_id in (select public.my_order_ids()));
create policy "own proof log"    on public.proof_events    for select to authenticated using (order_id in (select public.my_order_ids()));

-- ============================================================================
-- STORAGE: three private buckets, no public access, no direct policies.
-- The server hands out short-lived signed URLs after checking permissions.
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit) values
  ('artwork',    'artwork',    false, 26214400),   -- customer uploads, <account>/<uuid>.<ext>
  ('proofs',     'proofs',     false, 26214400),   -- watermarked previews, <order no>/...
  ('production', 'production', false, 52428800)    -- orders/<order no>/OrderID_ProductType_Date_Output
on conflict (id) do nothing;

-- ============================================================================
-- STAFF VIEWS
-- ============================================================================
-- jobs: one searchable row per order for the production dashboard.
-- security_invoker keeps Row Level Security in force for whoever queries it.
create view public.jobs with (security_invoker = true) as
select o.id, o.order_no, o.account_id, o.stage, o.payment_status, o.gross_pence, o.created_at, o.paid_at, o.archived_at,
       o.contact ->> 'name' as customer_name, o.contact ->> 'email' as customer_email,
       i.divisions, i.summary, i.units, i.lines, i.unlocked,
       (i.lines > 0 and i.lines = i.unlocked and o.payment_status = 'paid') as ready
from public.orders o
cross join lateral (
  select array_agg(distinct division_slug) as divisions,
         string_agg(product ->> 'name' || ' × ' || quantity, ', ' order by line_no) as summary,
         sum(quantity)::int as units, count(*)::int as lines, count(files_unlocked_at)::int as unlocked
  from public.order_items where order_id = o.id
) i;
grant select on public.jobs to authenticated, service_role;

-- report_summary: totals, weekly revenue and throughput by division since a date.
create function public.report_summary(p_since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with paid as (select * from public.orders where payment_status = 'paid' and paid_at >= p_since)
  select jsonb_build_object(
    'orders',  (select count(*) from paid),
    'gross',   (select coalesce(sum(gross_pence), 0) from paid),
    'net',     (select coalesce(sum(net_pence), 0) from paid),
    'vat',     (select coalesce(sum(vat_pence), 0) from paid),
    'units',   (select coalesce(sum(i.quantity), 0) from public.order_items i join paid on paid.id = i.order_id),
    'weeks',   (select coalesce(jsonb_agg(w order by w.week), '[]'::jsonb) from (
                  select g.week::date as week, coalesce(sum(p.net_pence), 0) as net, count(p.id) as orders
                  from generate_series(date_trunc('week', p_since), date_trunc('week', now()), '1 week') g(week)
                  left join paid p on date_trunc('week', p.paid_at) = g.week group by g.week) w),
    'divisions', (select coalesce(jsonb_agg(d order by d.sort), '[]'::jsonb) from (
                  select v.slug, v.name, v.sort, coalesce(sum(i.net_pence), 0) as net, coalesce(sum(i.quantity), 0) as units,
                         count(distinct i.order_id) as orders
                  from public.divisions v
                  left join (select i.* from public.order_items i join paid on paid.id = i.order_id) i on i.division_slug = v.slug
                  group by v.slug, v.name, v.sort) d),
    'stages',  (select coalesce(jsonb_object_agg(stage, n), '{}'::jsonb) from (
                  select stage, count(*) as n from public.orders where archived_at is null group by stage) s))
$$;
revoke all on function public.report_summary(timestamptz) from public, anon, authenticated;
grant execute on function public.report_summary(timestamptz) to service_role;
