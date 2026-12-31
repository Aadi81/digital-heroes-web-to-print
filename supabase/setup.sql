-- GENERATED: every migration in one file, for the Supabase SQL editor. Run once on a NEW, EMPTY project.
begin;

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

-- GENERATED by scripts/build-seed.mjs. The six divisions, products, prices, templates and gallery.

insert into public.divisions (slug, name, blurb, sort) values ('labels', 'Labels & stickers', 'Any size, any shape, kiss-cut on a sheet or roll.', 0);
insert into public.divisions (slug, name, blurb, sort) values ('race-numbers', 'Race & event numbers', 'Every runner''s own number and name, from one CSV.', 1);
insert into public.divisions (slug, name, blurb, sort) values ('mtb-boards', 'MTB boards', 'Number boards that survive mud, rain and tree roots.', 2);
insert into public.divisions (slug, name, blurb, sort) values ('stamps', 'Stamps', 'Self-inking stamps, cut from your own artwork.', 3);
insert into public.divisions (slug, name, blurb, sort) values ('trophies', 'Trophies', 'Engraved plates and awards for club nights and finals.', 4);
insert into public.divisions (slug, name, blurb, sort) values ('laser-cut', 'Laser-cut work', 'Birch, acrylic and leather, cut and engraved to size.', 5);

-- Custom labels
insert into public.products (slug, division_slug, name, file_code, blurb, params, sort) values ('custom-labels', 'labels', 'Custom labels', 'Label', 'Product, jar and shipping labels at the exact size you need.', '{"size":{"min_w":20,"max_w":300,"min_h":20,"max_h":300,"step":1,"presets":[{"name":"Jar","w":80,"h":50},{"name":"Bottle","w":90,"h":120},{"name":"Round 60","w":60,"h":60},{"name":"Shipping","w":150,"h":100}]},"shapes":["rounded","rect","circle"],"materials":[{"id":"white-vinyl","name":"White vinyl","factor":1,"colour":"#FFFFFF","note":"Waterproof, wipes clean"},{"id":"kraft","name":"Kraft paper","factor":0.9,"colour":"#C9A27A","note":"Uncoated, warm brown"},{"id":"clear","name":"Clear film","factor":1.25,"colour":"#EAF1F4","note":"No-label look on glass"}],"options":[{"id":"finish","name":"Finish","choices":[{"id":"matt","name":"Matt","add_pence":0},{"id":"gloss","name":"Gloss","add_pence":0},{"id":"soft","name":"Soft-touch laminate","add_pence":3}]}],"bleed_mm":2,"safe_mm":2,"dpi":400,"min_font_pt":5,"max_font_pt":300,"inks":["#15171A","#FFFFFF","#D6006C","#0057B8","#00843D","#F2B705","#E4572E","#5B2A86","#7A8089"],"colour_mode":"full","mockup":"label","variable_data":true}'::jsonb, 0);
insert into public.price_rules (product_id, setup_pence, base_pence, per_cm2_pence, min_qty) values ((select id from public.products where slug = 'custom-labels'), 500, 3, 0.25, 10);
insert into public.volume_tiers values ((select id from public.products where slug = 'custom-labels'), 100, 10);
insert into public.volume_tiers values ((select id from public.products where slug = 'custom-labels'), 250, 18);
insert into public.volume_tiers values ((select id from public.products where slug = 'custom-labels'), 500, 26);
insert into public.volume_tiers values ((select id from public.products where slug = 'custom-labels'), 1000, 35);
insert into public.volume_tiers values ((select id from public.products where slug = 'custom-labels'), 5000, 48);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'custom-labels'), 'Hot sauce', '{"background":{"style":"solid","a":"#D6006C","b":"#D6006C","ratio":0.25},"elements":[{"type":"text","content":"NO. 7","x":0.08,"y":0.06,"w":0.84,"h":0.14,"font":"plex-mono","color":"#FFFFFF","align":"center","tracking":80},{"type":"text","content":"Scotch\nBonnet","x":0.04,"y":0.22,"w":0.92,"h":0.5,"font":"dm-serif","color":"#FFFFFF","align":"center"},{"type":"text","content":"FERMENTED CHILLI SAUCE","x":0.08,"y":0.78,"w":0.84,"h":0.12,"font":"poppins-semibold","color":"#FFFFFF","align":"center","tracking":60}]}'::jsonb, 0);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'custom-labels'), 'Maker''s mark', '{"background":{"style":"header","a":"#FFFFFF","b":"#15171A","ratio":0.34},"elements":[{"type":"text","content":"SMALL BATCH","x":0.06,"y":0.05,"w":0.88,"h":0.2,"font":"bebas","color":"#FFFFFF","align":"center","tracking":120},{"type":"text","content":"Oat & Honey","x":0.05,"y":0.38,"w":0.9,"h":0.32,"font":"yellowtail","color":"#15171A","align":"center"},{"type":"text","content":"Batch {{batch}}   Best before {{date}}","x":0.06,"y":0.78,"w":0.88,"h":0.12,"font":"plex-mono","color":"#15171A","align":"center"}]}'::jsonb, 1);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'custom-labels'), 'Blank', '{"background":{"style":"solid","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"Your text","x":0.1,"y":0.35,"w":0.8,"h":0.3,"font":"archivo-black","color":"#15171A","align":"center"}]}'::jsonb, 2);

-- Die-cut stickers
insert into public.products (slug, division_slug, name, file_code, blurb, params, sort) values ('die-cut-stickers', 'labels', 'Die-cut stickers', 'Sticker', 'Thick vinyl stickers for laptops, helmets and shop windows.', '{"size":{"min_w":30,"max_w":200,"min_h":30,"max_h":200,"step":1,"presets":[{"name":"Small round","w":50,"h":50},{"name":"Large round","w":90,"h":90},{"name":"Bumper","w":200,"h":60}]},"shapes":["circle","rounded","rect"],"materials":[{"id":"vinyl","name":"Laminated vinyl","factor":1,"colour":"#FFFFFF","note":"Five years outdoors"},{"id":"holo","name":"Holographic","factor":1.6,"colour":"#DCE6F5","note":"Shifts colour in light"}],"options":[{"id":"backing","name":"Backing","choices":[{"id":"plain","name":"Plain","add_pence":0},{"id":"split","name":"Split back, easy peel","add_pence":2}]}],"bleed_mm":3,"safe_mm":3,"dpi":400,"min_font_pt":5,"max_font_pt":400,"inks":["#15171A","#FFFFFF","#D6006C","#0057B8","#00843D","#F2B705","#E4572E","#5B2A86","#7A8089"],"colour_mode":"full","mockup":"label","variable_data":false}'::jsonb, 1);
insert into public.price_rules (product_id, setup_pence, base_pence, per_cm2_pence, min_qty) values ((select id from public.products where slug = 'die-cut-stickers'), 800, 12, 0.6, 10);
insert into public.volume_tiers values ((select id from public.products where slug = 'die-cut-stickers'), 100, 12);
insert into public.volume_tiers values ((select id from public.products where slug = 'die-cut-stickers'), 250, 20);
insert into public.volume_tiers values ((select id from public.products where slug = 'die-cut-stickers'), 500, 30);
insert into public.volume_tiers values ((select id from public.products where slug = 'die-cut-stickers'), 1000, 40);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'die-cut-stickers'), 'Club badge', '{"background":{"style":"solid","a":"#0057B8","b":"#0057B8","ratio":0.25},"elements":[{"type":"text","content":"EST. 2019","x":0.28,"y":0.14,"w":0.44,"h":0.09,"font":"poppins-semibold","color":"#FFFFFF","align":"center","tracking":100},{"type":"text","content":"PEDAL\nCLUB","x":0.13,"y":0.27,"w":0.74,"h":0.42,"font":"archivo-black","color":"#F2B705","align":"center"},{"type":"text","content":"Sundays, any weather","x":0.24,"y":0.75,"w":0.52,"h":0.09,"font":"poppins","color":"#FFFFFF","align":"center"}]}'::jsonb, 0);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'die-cut-stickers'), 'Blank', '{"background":{"style":"solid","a":"#F2B705","b":"#F2B705","ratio":0.25},"elements":[{"type":"text","content":"HELLO","x":0.18,"y":0.35,"w":0.64,"h":0.3,"font":"archivo-black","color":"#15171A","align":"center"}]}'::jsonb, 1);

-- Race bibs
insert into public.products (slug, division_slug, name, file_code, blurb, params, sort) values ('race-bibs', 'race-numbers', 'Race bibs', 'RaceBib', 'Tear-proof bibs with a different number and name on every one.', '{"size":{"min_w":120,"max_w":260,"min_h":100,"max_h":240,"step":1,"presets":[{"name":"Standard","w":210,"h":200},{"name":"A5 landscape","w":210,"h":148},{"name":"Kids","w":150,"h":120}]},"shapes":["rect","rounded"],"materials":[{"id":"tyvek","name":"Tyvek","factor":1,"colour":"#FFFFFF","note":"Tear-proof and waterproof"},{"id":"recycled","name":"Recycled synthetic","factor":1.15,"colour":"#F6F5EF","note":"Same strength, less new plastic"}],"options":[{"id":"fixing","name":"Fixings","choices":[{"id":"none","name":"None","add_pence":0},{"id":"pins","name":"4 safety pins","add_pence":6},{"id":"clips","name":"Bib clips","add_pence":45}]}],"bleed_mm":3,"safe_mm":10,"dpi":300,"min_font_pt":14,"max_font_pt":700,"inks":["#15171A","#FFFFFF","#D6006C","#0057B8","#00843D","#F2B705","#E4572E","#5B2A86","#7A8089"],"colour_mode":"full","mockup":"bib","variable_data":true}'::jsonb, 2);
insert into public.price_rules (product_id, setup_pence, base_pence, per_cm2_pence, min_qty) values ((select id from public.products where slug = 'race-bibs'), 1200, 45, 0.12, 1);
insert into public.volume_tiers values ((select id from public.products where slug = 'race-bibs'), 100, 10);
insert into public.volume_tiers values ((select id from public.products where slug = 'race-bibs'), 250, 16);
insert into public.volume_tiers values ((select id from public.products where slug = 'race-bibs'), 500, 24);
insert into public.volume_tiers values ((select id from public.products where slug = 'race-bibs'), 1000, 32);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'race-bibs'), 'City 10K', '{"background":{"style":"header","a":"#FFFFFF","b":"#D6006C","ratio":0.24},"elements":[{"type":"text","content":"HARBOUR CITY 10K","x":0,"y":-0.01,"w":1,"h":0.13,"font":"bebas","color":"#FFFFFF","align":"center","tracking":60},{"type":"text","content":"{{number}}","x":0,"y":0.24,"w":1,"h":0.52,"font":"archivo-black","color":"#15171A","align":"center"},{"type":"text","content":"{{name}}","x":0.04,"y":0.82,"w":0.92,"h":0.16,"font":"poppins-semibold","color":"#15171A","align":"center"}]}'::jsonb, 0);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'race-bibs'), 'Night run', '{"background":{"style":"solid","a":"#15171A","b":"#15171A","ratio":0.25},"elements":[{"type":"text","content":"{{number}}","x":0,"y":0.12,"w":1,"h":0.56,"font":"bebas","color":"#F2B705","align":"center"},{"type":"shape","shape":"rect","x":0,"y":0.72,"w":1,"h":0.012,"color":"#F2B705"},{"type":"text","content":"{{name}}","x":0,"y":0.77,"w":0.62,"h":0.17,"font":"poppins-semibold","color":"#FFFFFF","align":"left"},{"type":"text","content":"NIGHT RUN","x":0.66,"y":0.79,"w":0.34,"h":0.13,"font":"bebas","color":"#F2B705","align":"right"}]}'::jsonb, 1);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'race-bibs'), 'Plain number', '{"background":{"style":"solid","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"{{number}}","x":0,"y":0.15,"w":1,"h":0.7,"font":"archivo-black","color":"#15171A","align":"center"}]}'::jsonb, 2);

-- MTB number boards
insert into public.products (slug, division_slug, name, file_code, blurb, params, sort) values ('mtb-number-boards', 'mtb-boards', 'MTB number boards', 'MTBBoard', 'Corrugated handlebar boards with cable-tie slots.', '{"size":{"min_w":120,"max_w":240,"min_h":120,"max_h":260,"step":1,"presets":[{"name":"Enduro","w":170,"h":190},{"name":"XC","w":150,"h":150},{"name":"Downhill","w":200,"h":230}]},"shapes":["rounded"],"materials":[{"id":"corrugated","name":"2 mm fluted board","factor":1,"colour":"#FFFFFF","note":"Light and stiff"},{"id":"solid-pp","name":"Solid polypropylene","factor":1.4,"colour":"#FFFFFF","note":"Season-long use"}],"options":[{"id":"ties","name":"Cable ties","choices":[{"id":"none","name":"None","add_pence":0},{"id":"four","name":"4 ties","add_pence":12}]}],"bleed_mm":3,"safe_mm":14,"dpi":300,"min_font_pt":16,"max_font_pt":800,"inks":["#15171A","#FFFFFF","#D6006C","#0057B8","#00843D","#F2B705","#E4572E","#5B2A86","#7A8089"],"colour_mode":"full","mockup":"mtb","variable_data":true}'::jsonb, 3);
insert into public.price_rules (product_id, setup_pence, base_pence, per_cm2_pence, min_qty) values ((select id from public.products where slug = 'mtb-number-boards'), 1000, 140, 0.35, 1);
insert into public.volume_tiers values ((select id from public.products where slug = 'mtb-number-boards'), 25, 5);
insert into public.volume_tiers values ((select id from public.products where slug = 'mtb-number-boards'), 100, 12);
insert into public.volume_tiers values ((select id from public.products where slug = 'mtb-number-boards'), 250, 18);
insert into public.volume_tiers values ((select id from public.products where slug = 'mtb-number-boards'), 500, 25);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'mtb-number-boards'), 'Enduro', '{"background":{"style":"footer","a":"#FFFFFF","b":"#00843D","ratio":0.3},"elements":[{"type":"text","content":"GREENWOOD ENDURO","x":0,"y":0.01,"w":1,"h":0.12,"font":"bebas","color":"#15171A","align":"center","tracking":40},{"type":"text","content":"{{number}}","x":0,"y":0.16,"w":1,"h":0.52,"font":"archivo-black","color":"#15171A","align":"center"},{"type":"text","content":"{{name}}","x":0,"y":0.8,"w":1,"h":0.15,"font":"poppins-semibold","color":"#FFFFFF","align":"center"}]}'::jsonb, 0);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'mtb-number-boards'), 'Downhill', '{"background":{"style":"diagonal","a":"#F2B705","b":"#15171A","ratio":0.42},"elements":[{"type":"text","content":"DH","x":0,"y":0.02,"w":0.3,"h":0.16,"font":"black-stencil","color":"#15171A","align":"left"},{"type":"text","content":"{{number}}","x":0,"y":0.22,"w":1,"h":0.42,"font":"archivo-black","color":"#15171A","align":"center"},{"type":"text","content":"{{name}}","x":0.3,"y":0.84,"w":0.7,"h":0.13,"font":"poppins-semibold","color":"#FFFFFF","align":"right"}]}'::jsonb, 1);

-- Self-inking stamps
insert into public.products (slug, division_slug, name, file_code, blurb, params, sort) values ('self-inking-stamps', 'stamps', 'Self-inking stamps', 'Stamp', 'Up to 10,000 clean impressions before a new pad.', '{"size":{"min_w":20,"max_w":100,"min_h":10,"max_h":70,"step":1,"presets":[{"name":"Address","w":60,"h":25},{"name":"Round 40","w":40,"h":40},{"name":"Office","w":70,"h":40}]},"shapes":["rect","circle"],"materials":[{"id":"standard","name":"Standard body","factor":1,"colour":"#FBFAF7","note":"Everyday desk use"},{"id":"heavy","name":"Metal-core body","factor":1.45,"colour":"#FBFAF7","note":"Warehouse use"}],"options":[{"id":"ink","name":"Ink pad","choices":[{"id":"black","name":"Black","add_pence":0},{"id":"blue","name":"Blue","add_pence":0},{"id":"red","name":"Red","add_pence":0}]}],"bleed_mm":0,"safe_mm":1,"dpi":1200,"min_font_pt":6,"max_font_pt":120,"inks":["#15171A"],"colour_mode":"mono","mockup":"stamp","variable_data":false}'::jsonb, 4);
insert into public.price_rules (product_id, setup_pence, base_pence, per_cm2_pence, min_qty) values ((select id from public.products where slug = 'self-inking-stamps'), 0, 1100, 28, 1);
insert into public.volume_tiers values ((select id from public.products where slug = 'self-inking-stamps'), 10, 8);
insert into public.volume_tiers values ((select id from public.products where slug = 'self-inking-stamps'), 25, 12);
insert into public.volume_tiers values ((select id from public.products where slug = 'self-inking-stamps'), 100, 20);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'self-inking-stamps'), 'Address', '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"Millbrook Pottery","x":0,"y":0.02,"w":1,"h":0.36,"font":"dm-serif","color":"#15171A","align":"center"},{"type":"shape","shape":"rect","x":0,"y":0.44,"w":1,"h":0.025,"color":"#15171A"},{"type":"text","content":"Unit 4, Canal Yard","x":0,"y":0.52,"w":1,"h":0.21,"font":"poppins","color":"#15171A","align":"center"},{"type":"text","content":"Leeds LS10 1AB","x":0,"y":0.76,"w":1,"h":0.21,"font":"poppins","color":"#15171A","align":"center"}]}'::jsonb, 0);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'self-inking-stamps'), 'Approved', '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"APPROVED","x":0.08,"y":0.3,"w":0.84,"h":0.4,"font":"black-stencil","color":"#15171A","align":"center"}]}'::jsonb, 1);

-- Engraved trophies
insert into public.products (slug, division_slug, name, file_code, blurb, params, sort) values ('engraved-trophies', 'trophies', 'Engraved trophies', 'Trophy', 'A solid award with a plate engraved for each winner.', '{"size":{"min_w":50,"max_w":120,"min_h":30,"max_h":100,"step":1,"presets":[{"name":"Classic plate","w":80,"h":50},{"name":"Tall plate","w":70,"h":90},{"name":"Slim plate","w":100,"h":35}]},"shapes":["rect","rounded"],"materials":[{"id":"brass","name":"Brushed brass","factor":1,"colour":"#D9B45B","note":"Dark engraving"},{"id":"steel","name":"Brushed steel","factor":1,"colour":"#C9CED3","note":"Dark engraving"},{"id":"walnut","name":"Walnut inlay","factor":1.2,"colour":"#A9794F","note":"Burnt engraving"}],"options":[{"id":"base","name":"Base","choices":[{"id":"black","name":"Black base","add_pence":0},{"id":"walnut","name":"Walnut base","add_pence":350}]}],"bleed_mm":0,"safe_mm":4,"dpi":600,"min_font_pt":8,"max_font_pt":160,"inks":["#15171A"],"colour_mode":"mono","mockup":"trophy","variable_data":true}'::jsonb, 5);
insert into public.price_rules (product_id, setup_pence, base_pence, per_cm2_pence, min_qty) values ((select id from public.products where slug = 'engraved-trophies'), 0, 1450, 6, 1);
insert into public.volume_tiers values ((select id from public.products where slug = 'engraved-trophies'), 10, 6);
insert into public.volume_tiers values ((select id from public.products where slug = 'engraved-trophies'), 25, 10);
insert into public.volume_tiers values ((select id from public.products where slug = 'engraved-trophies'), 100, 18);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'engraved-trophies'), 'Champion', '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"CLUB CHAMPION","x":0,"y":0.03,"w":1,"h":0.2,"font":"bebas","color":"#15171A","align":"center","tracking":120},{"type":"text","content":"{{name}}","x":0,"y":0.29,"w":1,"h":0.38,"font":"dm-serif","color":"#15171A","align":"center"},{"type":"text","content":"2027","x":0.2,"y":0.76,"w":0.6,"h":0.2,"font":"plex-mono","color":"#15171A","align":"center"}]}'::jsonb, 0);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'engraved-trophies'), 'Thank you', '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"Thank you","x":0,"y":0.05,"w":1,"h":0.42,"font":"yellowtail","color":"#15171A","align":"center"},{"type":"text","content":"for ten years of early starts","x":0.04,"y":0.62,"w":0.92,"h":0.22,"font":"poppins","color":"#15171A","align":"center"}]}'::jsonb, 1);

-- Laser-cut signs
insert into public.products (slug, division_slug, name, file_code, blurb, params, sort) values ('laser-cut-signs', 'laser-cut', 'Laser-cut signs', 'LaserCut', 'Shop signs, tags and table numbers with a sealed edge.', '{"size":{"min_w":40,"max_w":500,"min_h":40,"max_h":400,"step":1,"presets":[{"name":"Table number","w":100,"h":100},{"name":"Door sign","w":200,"h":90},{"name":"Shop sign","w":450,"h":200}]},"shapes":["rounded","circle","rect"],"materials":[{"id":"birch","name":"3 mm birch ply","factor":1,"colour":"#E3C795","note":"Engraves warm brown"},{"id":"acrylic","name":"3 mm frosted acrylic","factor":1.35,"colour":"#DDE7E8","note":"Clean, bright edge"},{"id":"leather","name":"Veg-tan leather","factor":1.8,"colour":"#B9774A","note":"Tags and patches"}],"options":[{"id":"holes","name":"Fixing","choices":[{"id":"none","name":"None","add_pence":0},{"id":"pads","name":"Adhesive pads","add_pence":25},{"id":"standoffs","name":"Steel standoffs","add_pence":280}]}],"bleed_mm":0,"safe_mm":5,"dpi":300,"min_font_pt":10,"max_font_pt":700,"inks":["#3A2417"],"colour_mode":"mono","mockup":"laser","variable_data":true}'::jsonb, 6);
insert into public.price_rules (product_id, setup_pence, base_pence, per_cm2_pence, min_qty) values ((select id from public.products where slug = 'laser-cut-signs'), 600, 180, 1.6, 1);
insert into public.volume_tiers values ((select id from public.products where slug = 'laser-cut-signs'), 25, 8);
insert into public.volume_tiers values ((select id from public.products where slug = 'laser-cut-signs'), 100, 15);
insert into public.volume_tiers values ((select id from public.products where slug = 'laser-cut-signs'), 250, 22);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'laser-cut-signs'), 'Door sign', '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"The Workshop","x":0,"y":0.1,"w":1,"h":0.5,"font":"yellowtail","color":"#3A2417","align":"center"},{"type":"text","content":"PLEASE KNOCK LOUDLY","x":0.05,"y":0.72,"w":0.9,"h":0.16,"font":"poppins-semibold","color":"#3A2417","align":"center","tracking":100}]}'::jsonb, 0);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'laser-cut-signs'), 'Table number', '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"TABLE","x":0.24,"y":0.12,"w":0.52,"h":0.12,"font":"poppins-semibold","color":"#3A2417","align":"center","tracking":160},{"type":"text","content":"{{number}}","x":0.14,"y":0.28,"w":0.72,"h":0.54,"font":"dm-serif","color":"#3A2417","align":"center"}]}'::jsonb, 1);

-- Finisher medals
insert into public.products (slug, division_slug, name, file_code, blurb, params, sort) values ('finisher-medals', 'laser-cut', 'Finisher medals', 'Medal', 'Round birch or acrylic medals, engraved per finisher.', '{"size":{"min_w":50,"max_w":100,"min_h":50,"max_h":100,"step":1,"presets":[{"name":"Medal 70","w":70,"h":70},{"name":"Medal 90","w":90,"h":90}]},"shapes":["circle"],"materials":[{"id":"birch","name":"3 mm birch ply","factor":1,"colour":"#E3C795","note":"Engraves warm brown"},{"id":"acrylic","name":"3 mm frosted acrylic","factor":1.35,"colour":"#DDE7E8","note":"Clean, bright edge"}],"options":[{"id":"ribbon","name":"Ribbon","choices":[{"id":"none","name":"None","add_pence":0},{"id":"plain","name":"Plain ribbon","add_pence":40}]}],"bleed_mm":0,"safe_mm":4,"dpi":600,"min_font_pt":7,"max_font_pt":200,"inks":["#3A2417"],"colour_mode":"mono","mockup":"laser","variable_data":true}'::jsonb, 7);
insert into public.price_rules (product_id, setup_pence, base_pence, per_cm2_pence, min_qty) values ((select id from public.products where slug = 'finisher-medals'), 600, 110, 1.3, 1);
insert into public.volume_tiers values ((select id from public.products where slug = 'finisher-medals'), 50, 8);
insert into public.volume_tiers values ((select id from public.products where slug = 'finisher-medals'), 100, 15);
insert into public.volume_tiers values ((select id from public.products where slug = 'finisher-medals'), 250, 24);
insert into public.volume_tiers values ((select id from public.products where slug = 'finisher-medals'), 500, 30);
insert into public.templates (product_id, name, doc, sort) values ((select id from public.products where slug = 'finisher-medals'), 'Finisher', '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"FINISHER","x":0.2,"y":0.18,"w":0.6,"h":0.12,"font":"poppins-semibold","color":"#3A2417","align":"center","tracking":120},{"type":"text","content":"10K","x":0.14,"y":0.32,"w":0.72,"h":0.36,"font":"archivo-black","color":"#3A2417","align":"center"},{"type":"text","content":"{{name}}","x":0.2,"y":0.73,"w":0.6,"h":0.1,"font":"poppins","color":"#3A2417","align":"center"}]}'::jsonb, 0);

-- Gallery
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'race-bibs'), 'Harbour City 10K', '1,200 bibs, one CSV, 48 hours', '{"w":210,"h":200,"shape":"rect","material":"tyvek","options":{}}'::jsonb, '{"background":{"style":"header","a":"#FFFFFF","b":"#0057B8","ratio":0.24},"elements":[{"type":"text","content":"HARBOUR CITY 10K","x":0,"y":-0.01,"w":1,"h":0.13,"font":"bebas","color":"#FFFFFF","align":"center","tracking":60},{"type":"text","content":"2048","x":0,"y":0.24,"w":1,"h":0.52,"font":"archivo-black","color":"#15171A","align":"center"},{"type":"text","content":"PRIYA","x":0.04,"y":0.82,"w":0.92,"h":0.16,"font":"poppins-semibold","color":"#0057B8","align":"center"}]}'::jsonb, 0);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'custom-labels'), 'Oat & Honey granola', 'Kraft jar labels, soft-touch', '{"w":100,"h":70,"shape":"rounded","material":"kraft","options":{}}'::jsonb, '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"SMALL BATCH","x":0.2,"y":0.06,"w":0.6,"h":0.13,"font":"poppins-semibold","color":"#15171A","align":"center","tracking":140},{"type":"text","content":"Oat & Honey","x":0,"y":0.26,"w":1,"h":0.42,"font":"yellowtail","color":"#15171A","align":"center"},{"type":"text","content":"GRANOLA 350G","x":0.2,"y":0.78,"w":0.6,"h":0.13,"font":"plex-mono","color":"#15171A","align":"center"}]}'::jsonb, 1);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'mtb-number-boards'), 'Greenwood Enduro', 'Boards with rider names', '{"w":170,"h":190,"shape":"rounded","material":"corrugated","options":{}}'::jsonb, '{"background":{"style":"diagonal","a":"#F2B705","b":"#15171A","ratio":0.42},"elements":[{"type":"text","content":"GWE","x":0,"y":0.02,"w":0.4,"h":0.14,"font":"black-stencil","color":"#15171A","align":"left"},{"type":"text","content":"77","x":0,"y":0.2,"w":1,"h":0.46,"font":"archivo-black","color":"#15171A","align":"center"},{"type":"text","content":"MORGAN","x":0.35,"y":0.84,"w":0.65,"h":0.13,"font":"poppins-semibold","color":"#FFFFFF","align":"right"}]}'::jsonb, 2);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'self-inking-stamps'), 'Millbrook Pottery', 'Round studio stamp', '{"w":40,"h":40,"shape":"circle","material":"standard","options":{}}'::jsonb, '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"MADE BY HAND","x":0.2,"y":0.2,"w":0.6,"h":0.1,"font":"poppins-semibold","color":"#15171A","align":"center","tracking":60},{"type":"text","content":"Millbrook","x":0.08,"y":0.34,"w":0.84,"h":0.3,"font":"dm-serif","color":"#15171A","align":"center"},{"type":"text","content":"LEEDS","x":0.32,"y":0.71,"w":0.36,"h":0.11,"font":"poppins-semibold","color":"#15171A","align":"center","tracking":160}]}'::jsonb, 3);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'engraved-trophies'), 'Club night awards', 'Brass plates on black bases', '{"w":80,"h":50,"shape":"rect","material":"brass","options":{}}'::jsonb, '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"MOST IMPROVED","x":0,"y":0.03,"w":1,"h":0.2,"font":"bebas","color":"#15171A","align":"center","tracking":120},{"type":"text","content":"Sam Okafor","x":0,"y":0.29,"w":1,"h":0.38,"font":"dm-serif","color":"#15171A","align":"center"},{"type":"text","content":"2026","x":0.2,"y":0.76,"w":0.6,"h":0.2,"font":"plex-mono","color":"#15171A","align":"center"}]}'::jsonb, 4);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'laser-cut-signs'), 'The Reading Room', 'Birch door sign, 200 mm wide', '{"w":200,"h":90,"shape":"rounded","material":"birch","options":{}}'::jsonb, '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"The Reading Room","x":0,"y":0.12,"w":1,"h":0.5,"font":"yellowtail","color":"#3A2417","align":"center"},{"type":"text","content":"QUIET UNTIL FOUR","x":0.1,"y":0.72,"w":0.8,"h":0.16,"font":"poppins-semibold","color":"#3A2417","align":"center","tracking":120}]}'::jsonb, 5);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'die-cut-stickers'), 'Pedal Club', 'Helmet stickers, 90 mm', '{"w":90,"h":90,"shape":"circle","material":"vinyl","options":{}}'::jsonb, '{"background":{"style":"solid","a":"#E4572E","b":"#E4572E","ratio":0.25},"elements":[{"type":"text","content":"EST. 2019","x":0.28,"y":0.14,"w":0.44,"h":0.09,"font":"poppins-semibold","color":"#FFFFFF","align":"center","tracking":100},{"type":"text","content":"PEDAL\nCLUB","x":0.13,"y":0.27,"w":0.74,"h":0.42,"font":"archivo-black","color":"#FFFFFF","align":"center"},{"type":"text","content":"Sundays, any weather","x":0.24,"y":0.75,"w":0.52,"h":0.09,"font":"poppins","color":"#FFFFFF","align":"center"}]}'::jsonb, 6);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'finisher-medals'), 'Coast Path 10K', 'Birch medals for 300 finishers', '{"w":70,"h":70,"shape":"circle","material":"birch","options":{}}'::jsonb, '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"COAST PATH","x":0.2,"y":0.18,"w":0.6,"h":0.12,"font":"poppins-semibold","color":"#3A2417","align":"center","tracking":100},{"type":"text","content":"10K","x":0.14,"y":0.32,"w":0.72,"h":0.36,"font":"archivo-black","color":"#3A2417","align":"center"},{"type":"text","content":"FINISHER","x":0.25,"y":0.74,"w":0.5,"h":0.1,"font":"poppins-semibold","color":"#3A2417","align":"center","tracking":80}]}'::jsonb, 7);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'custom-labels'), 'Scotch Bonnet No. 7', 'Gloss bottle labels', '{"w":90,"h":120,"shape":"rounded","material":"white-vinyl","options":{}}'::jsonb, '{"background":{"style":"solid","a":"#D6006C","b":"#D6006C","ratio":0.25},"elements":[{"type":"text","content":"NO. 7","x":0.2,"y":0.06,"w":0.6,"h":0.1,"font":"plex-mono","color":"#FFFFFF","align":"center"},{"type":"text","content":"Scotch\nBonnet","x":0.02,"y":0.24,"w":0.96,"h":0.42,"font":"dm-serif","color":"#FFFFFF","align":"center"},{"type":"shape","shape":"rect","x":0.3,"y":0.74,"w":0.4,"h":0.008,"color":"#FFFFFF"},{"type":"text","content":"FERMENTED CHILLI SAUCE","x":0.06,"y":0.8,"w":0.88,"h":0.09,"font":"poppins-semibold","color":"#FFFFFF","align":"center","tracking":40}]}'::jsonb, 8);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'race-bibs'), 'Midnight Mile', 'Black Tyvek look, yellow figures', '{"w":210,"h":148,"shape":"rounded","material":"tyvek","options":{}}'::jsonb, '{"background":{"style":"solid","a":"#15171A","b":"#15171A","ratio":0.25},"elements":[{"type":"text","content":"316","x":0,"y":0.05,"w":1,"h":0.62,"font":"bebas","color":"#F2B705","align":"center"},{"type":"shape","shape":"rect","x":0,"y":0.74,"w":1,"h":0.014,"color":"#F2B705"},{"type":"text","content":"AIKO","x":0,"y":0.8,"w":0.6,"h":0.19,"font":"poppins-semibold","color":"#FFFFFF","align":"left"},{"type":"text","content":"MIDNIGHT MILE","x":0.62,"y":0.83,"w":0.38,"h":0.13,"font":"bebas","color":"#F2B705","align":"right"}]}'::jsonb, 9);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'laser-cut-signs'), 'Wedding table numbers', 'Set of 14 in frosted acrylic', '{"w":100,"h":100,"shape":"circle","material":"acrylic","options":{}}'::jsonb, '{"background":{"style":"none","a":"#FFFFFF","b":"#FFFFFF","ratio":0.25},"elements":[{"type":"text","content":"TABLE","x":0.28,"y":0.14,"w":0.44,"h":0.11,"font":"poppins-semibold","color":"#3A2417","align":"center","tracking":160},{"type":"text","content":"12","x":0.16,"y":0.28,"w":0.68,"h":0.52,"font":"dm-serif","color":"#3A2417","align":"center"}]}'::jsonb, 10);
insert into public.gallery_items (product_id, title, caption, config, doc, sort) values ((select id from public.products where slug = 'mtb-number-boards'), 'Forest XC League', 'Season boards, solid polypropylene', '{"w":150,"h":150,"shape":"rounded","material":"solid-pp","options":{}}'::jsonb, '{"background":{"style":"footer","a":"#FFFFFF","b":"#E4572E","ratio":0.3},"elements":[{"type":"text","content":"FOREST XC","x":0,"y":0.01,"w":1,"h":0.12,"font":"bebas","color":"#15171A","align":"center","tracking":60},{"type":"text","content":"508","x":0,"y":0.16,"w":1,"h":0.5,"font":"archivo-black","color":"#15171A","align":"center"},{"type":"text","content":"TOMASZ","x":0,"y":0.82,"w":1,"h":0.15,"font":"poppins-semibold","color":"#FFFFFF","align":"center"}]}'::jsonb, 11);

-- ============================================================================
-- RUPEES AND GST
-- ----------------------------------------------------------------------------
--   * All money becomes Indian rupees. Columns keep their *_pence names and hold
--     the minor unit, which is now paise (100 paise = 1 rupee).
--   * Every product carries its own GST rate: 5, 12 or 18 percent.
--   * Each order line stores the rate it was sold at. vat_pence holds its GST.
--   * Catalogue prices, and orders placed before this change, are converted at one
--     fixed factor: 1 penny becomes 40 paise. It is a price level, not an exchange rate.
-- Run once. A second run stops at the first statement and changes nothing.
-- ============================================================================
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'gst_rate') then
    raise exception 'The rupee and GST update has already been applied. Nothing was changed.';
  end if;
end $$;

-- ---------- Rates -----------------------------------------------------------
alter table public.products add column gst_rate numeric(4,2) not null default 18
  constraint products_gst_rate_slab check (gst_rate in (5, 12, 18));
update public.products set gst_rate = 12 where slug in ('race-bibs', 'engraved-trophies');
update public.products set gst_rate = 5  where slug in ('laser-cut-signs', 'finisher-medals');

alter table public.order_items add column gst_rate numeric(4,2) not null default 18;
alter table public.orders alter column currency set default 'INR';
comment on column public.orders.vat_rate is 'Blended GST rate of the order (tax / net). The exact rates are on order_items.gst_rate.';

-- ---------- Catalogue prices ------------------------------------------------
create function pg_temp.scale_options(p jsonb) returns jsonb language sql as $$
  select jsonb_set(p, '{options}', coalesce((
    select jsonb_agg(jsonb_set(g, '{choices}', (
      select jsonb_agg(jsonb_set(c, '{add_pence}', to_jsonb((c ->> 'add_pence')::numeric * 40)) order by cn)
      from jsonb_array_elements(g -> 'choices') with ordinality x(c, cn))) order by gn)
    from jsonb_array_elements(p -> 'options') with ordinality y(g, gn)), '[]'::jsonb))
$$;
update public.price_rules set setup_pence = setup_pence * 40, base_pence = base_pence * 40, per_cm2_pence = per_cm2_pence * 40;
update public.products set params = pg_temp.scale_options(params), updated_at = now();

-- ---------- Sample wording --------------------------------------------------
update public.templates set doc = replace(replace(doc::text, 'Unit 4, Canal Yard', 'Shop 14, Amer Road'), 'Leeds LS10 1AB', 'Jaipur 302002')::jsonb where doc::text like '%Leeds LS10 1AB%';
update public.gallery_items set doc = replace(doc::text, '"LEEDS"', '"JAIPUR"')::jsonb where doc::text like '%"LEEDS"%';

-- ---------- Orders placed before the change ---------------------------------
update public.order_items i set
  gst_rate = p.gst_rate, unit_net_pence = i.unit_net_pence * 40, setup_pence = i.setup_pence * 40, net_pence = i.net_pence * 40,
  vat_pence = round(i.net_pence * 40 * p.gst_rate / 100), gross_pence = i.net_pence * 40 + round(i.net_pence * 40 * p.gst_rate / 100),
  product = jsonb_set(i.product, '{params}', pg_temp.scale_options(i.product -> 'params')) || case when i.product ? 'price' then jsonb_build_object('price',
    (i.product -> 'price') || jsonb_build_object('setup_pence', (i.product #>> '{price,setup_pence}')::numeric * 40,
      'base_pence', (i.product #>> '{price,base_pence}')::numeric * 40, 'per_cm2_pence', (i.product #>> '{price,per_cm2_pence}')::numeric * 40)) else '{}'::jsonb end
from public.products p, public.orders o where p.id = i.product_id and o.id = i.order_id and o.currency = 'GBP';

update public.orders o set currency = 'INR', net_pence = t.net, vat_pence = t.tax, gross_pence = t.net + t.tax,
  vat_rate = case when t.net > 0 then round(t.tax::numeric / t.net, 4) else 0 end
from (select order_id, sum(net_pence)::int as net, sum(vat_pence)::int as tax from public.order_items group by order_id) t
where t.order_id = o.id and o.currency = 'GBP';
update public.payments y set amount_pence = o.gross_pence from public.orders o where o.id = y.order_id;

-- The sample customer's address moves to India.
update public.orders set address = '{"line1":"12 Residency Road","line2":"","city":"Bengaluru","state":"Karnataka","postcode":"560025","country":"India"}'
  where address ->> 'line1' = '12 Foundry Lane' and address ->> 'postcode' = 'LS10 1AB';
update public.accounts set address = '{"line1":"12 Residency Road","line2":"","city":"Bengaluru","state":"Karnataka","postcode":"560025","country":"India"}'
  where address ->> 'line1' = '12 Foundry Lane' and address ->> 'postcode' = 'LS10 1AB';

-- ---------- Functions that read or write the new column ---------------------
-- Creates order + lines + first event in one transaction, now with each line's GST rate.
create or replace function public.place_order(p_order jsonb, p_items jsonb, p_actor_name text)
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
      account_code, files_expected, gst_rate)
    values (v_order.id, v_line, (v_item ->> 'product_id')::uuid, v_item ->> 'division_slug',
      (v_item ->> 'design_id')::uuid, v_item -> 'product', v_item ->> 'name', (v_item ->> 'kind')::public.design_kind,
      v_item -> 'config', v_item -> 'doc', coalesce(v_item -> 'rows', '[]'::jsonb), (v_item ->> 'quantity')::int,
      (v_item ->> 'unit_net_pence')::numeric, (v_item ->> 'discount_pct')::numeric, (v_item ->> 'setup_pence')::int,
      (v_item ->> 'net_pence')::int, (v_item ->> 'vat_pence')::int, (v_item ->> 'gross_pence')::int,
      v_item ->> 'account_code', (v_item ->> 'files_expected')::int, (v_item ->> 'gst_rate')::numeric);
  end loop;
  if v_line = 0 then raise exception 'An order needs at least one line'; end if;

  insert into public.order_events (order_id, actor_id, actor_name, stage, message)
  values (v_order.id, v_order.user_id, p_actor_name, 'quote', 'Price locked, waiting for payment');
  return v_order;
end $$;

-- report_summary: adds GST collected at each rate.
create or replace function public.report_summary(p_since timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with paid as (select * from public.orders where payment_status = 'paid' and paid_at >= p_since)
  select jsonb_build_object(
    'orders',  (select count(*) from paid),
    'gross',   (select coalesce(sum(gross_pence), 0) from paid),
    'net',     (select coalesce(sum(net_pence), 0) from paid),
    'vat',     (select coalesce(sum(vat_pence), 0) from paid),
    'gst',     (select coalesce(jsonb_agg(g order by g.rate), '[]'::jsonb) from (
                  select i.gst_rate as rate, sum(i.net_pence) as net, sum(i.vat_pence) as tax
                  from public.order_items i join paid on paid.id = i.order_id group by i.gst_rate) g),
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

commit;
