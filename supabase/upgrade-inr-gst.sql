-- GENERATED: moves an existing Sixfold database to rupees and GST. Run once in the Supabase SQL editor.
begin;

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
