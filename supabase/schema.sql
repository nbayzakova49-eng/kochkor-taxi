-- =====================================================================
-- «В путь» — база данных такси (Supabase / PostgreSQL)
--
-- Как применить: Supabase → SQL Editor → New query → вставьте весь файл
-- → Run. Файл можно запускать повторно: он пересоздаёт функции, но не
-- удаляет таблицы и данные.
--
-- Принцип безопасности: приложения (пассажир, водитель, диспетчер) НЕ
-- читают и НЕ меняют таблицы напрямую. Все таблицы закрыты (RLS без
-- разрешающих правил). Работа идёт только через функции ниже, и каждая
-- функция сама проверяет, кто её вызывает и имеет ли он на это право.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Таблицы
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'passenger'
    check (role in ('passenger', 'driver', 'dispatcher')),
  full_name text not null default '' check (char_length(full_name) <= 80),
  phone text not null default '' check (char_length(phone) <= 20),
  created_at timestamptz not null default now()
);

create table if not exists public.tariffs (
  id text primary key,
  base_fare int not null,
  per_km int not null,
  per_min int not null,
  min_fare int not null
);

insert into public.tariffs (id, base_fare, per_km, per_min, min_fare) values
  ('economy', 70, 18, 2, 90),
  ('comfort', 100, 24, 3, 130),
  ('comfort_plus', 140, 30, 4, 180),
  ('business', 220, 42, 5, 280)
on conflict (id) do nothing;

-- Новые услуги. «Бизнес» остаётся в таблице только для старых заказов:
-- новые заказы по нему не принимаются (см. public._tariff_ids()).
insert into public.tariffs (id, base_fare, per_km, per_min, min_fare) values
  ('together', 40, 9, 1, 50),      -- «Вместе»: цена за одно место
  ('cargo', 300, 35, 5, 400),      -- «Грузотакси»: Портер, Газель
  ('food', 80, 15, 0, 100)         -- «Доставка еды»
on conflict (id) do nothing;

create table if not exists public.drivers (
  id uuid primary key references public.profiles (id) on delete cascade,
  car_model text not null check (char_length(car_model) between 1 and 60),
  car_color text not null default '' check (char_length(car_color) <= 30),
  plate_number text not null check (char_length(plate_number) between 1 and 15),
  tariff_ids text[] not null default '{economy}',
  is_active boolean not null default true,   -- диспетчер может заблокировать
  is_online boolean not null default false,  -- водитель сам выходит на линию
  lat double precision,
  lng double precision,
  heading real not null default 0,
  location_updated_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  passenger_id uuid references public.profiles (id) on delete set null,
  source text not null default 'app' check (source in ('app', 'phone')),
  created_by uuid references public.profiles (id) on delete set null,
  passenger_name text not null check (char_length(passenger_name) between 1 and 80),
  passenger_phone text not null check (passenger_phone ~ '^\+?[0-9]{9,15}$'),
  pickup_label text not null check (char_length(pickup_label) between 1 and 200),
  pickup_lat double precision not null,
  pickup_lng double precision not null,
  dest_label text not null check (char_length(dest_label) between 1 and 200),
  dest_lat double precision not null,
  dest_lng double precision not null,
  tariff_id text not null references public.tariffs (id),
  preferences text[] not null default '{}',
  price int not null check (price between 0 and 100000),
  distance_m int not null default 0 check (distance_m between 0 and 2000000),
  duration_s int not null default 0 check (duration_s between 0 and 200000),
  payment_type text not null check (payment_type in ('cash', 'qr', 'card')),
  cash_change text check (cash_change in ('exact', '500', '1000', '2000')),
  comment text check (char_length(comment) <= 300),
  status text not null default 'searching'
    check (status in ('searching', 'accepted', 'arrived', 'in_progress', 'completed', 'cancelled')),
  driver_id uuid references public.drivers (id) on delete set null,
  cancelled_by text check (cancelled_by in ('passenger', 'driver', 'dispatcher', 'system')),
  rating smallint check (rating between 1 and 5),
  tip int not null default 0 check (tip between 0 and 10000),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  arrived_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists orders_status_idx on public.orders (status, created_at desc);
create index if not exists orders_passenger_idx on public.orders (passenger_id, created_at desc);
create index if not exists orders_driver_idx on public.orders (driver_id, created_at desc);

-- У водителя не может быть двух поездок сразу, у пассажира — двух заказов сразу.
create unique index if not exists orders_one_active_per_driver
  on public.orders (driver_id)
  where status in ('accepted', 'arrived', 'in_progress');
create unique index if not exists orders_one_active_per_passenger
  on public.orders (passenger_id)
  where status in ('searching', 'accepted', 'arrived', 'in_progress')
    and passenger_id is not null;

-- ---------------------------------------------------------------------
-- Закрываем таблицы. Без разрешающих правил RLS никто, кроме функций
-- ниже, не может читать или менять данные.
-- ---------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.tariffs enable row level security;
alter table public.drivers enable row level security;
alter table public.orders enable row level security;

revoke all on public.profiles, public.drivers, public.orders from anon, authenticated;
revoke all on public.tariffs from anon, authenticated;
grant select on public.tariffs to anon, authenticated;

-- Серверу (секретный ключ) нужен доступ, чтобы проверять диспетчера и
-- создавать водителей. Нужно, если при создании проекта выключено
-- «автоматическое предоставление доступа к новым таблицам».
grant select, insert, update on public.profiles to service_role;
grant select, insert, update on public.drivers to service_role;
grant select on public.orders to service_role;

drop policy if exists "tariffs are public" on public.tariffs;
create policy "tariffs are public" on public.tariffs for select using (true);

-- ---------------------------------------------------------------------
-- Новый пользователь (в т.ч. анонимный пассажир) всегда получает роль
-- «passenger». Роль водителя/диспетчера выдаёт только сервер или SQL.
-- ---------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, role) values (new.id, 'passenger')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Вспомогательные функции (вызываются только из других функций)
-- ---------------------------------------------------------------------

create or replace function public._my_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public._require_role(p_role text)
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if coalesce(public._my_role(), '') <> p_role then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

-- Расстояние по прямой, метры.
create or replace function public._distance_m(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
)
returns double precision
language sql
immutable
as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

-- Подача — только в Кочкорском районе и рядом; назначение — по Кыргызстану.
create or replace function public._in_pickup_area(lat double precision, lng double precision)
returns boolean language sql immutable as $$
  select lat between 41.5 and 42.8 and lng between 74.8 and 76.7;
$$;

create or replace function public._in_country(lat double precision, lng double precision)
returns boolean language sql immutable as $$
  select lat between 39.1 and 43.3 and lng between 69.2 and 80.3;
$$;

create or replace function public._clean_phone(p text)
returns text language sql immutable as $$
  select regexp_replace(coalesce(p, ''), '[^0-9+]', '', 'g');
$$;

-- Тарифы, по которым принимаются новые заказы и работают водители.
create or replace function public._tariff_ids()
returns text[]
language sql
immutable
as $$
  select array['economy', 'together', 'comfort', 'comfort_plus', 'cargo', 'food'];
$$;

-- Доля службы с каждого заказа (20%). Остальное (80%) и чаевые — водителю.
create or replace function public._org_fee(p_price int)
returns int
language sql
immutable
as $$
  select round(coalesce(p_price, 0) * 0.20)::int;
$$;

-- Нижняя граница цены: считаем по прямой (реальная дорога всегда длиннее),
-- поэтому честная цена из приложения никогда не будет ниже. Защищает от
-- подмены цены на «1 сом».
create or replace function public._min_price(
  p_tariff_id text, p_km double precision, p_preferences text[]
)
returns int
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  t public.tariffs;
  v_raw int;
  v_extras int := 0;
begin
  select * into t from public.tariffs where id = p_tariff_id;
  if not found then
    raise exception 'bad_tariff';
  end if;
  -- Минуты считаем как при 60 км/ч.
  v_raw := round((t.base_fare + greatest(0.5, p_km) * t.per_km
                  + greatest(2, p_km) * t.per_min) / 5.0) * 5;
  if 'child_seat' = any (p_preferences) then v_extras := v_extras + 80; end if;
  if 'pet' = any (p_preferences) then v_extras := v_extras + 50; end if;
  return greatest(t.min_fare, v_raw) + v_extras;
end;
$$;

-- Заказы, которые никто не взял за 30 минут, отменяются автоматически.
create or replace function public._expire_old_orders()
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.orders
     set status = 'cancelled', cancelled_by = 'system', finished_at = now()
   where status = 'searching' and created_at < now() - interval '30 minutes';
$$;

-- Проверка общих полей заказа (для пассажира и диспетчера).
create or replace function public._validate_order_input(
  p_passenger_name text, p_passenger_phone text,
  p_pickup_label text, p_pickup_lat double precision, p_pickup_lng double precision,
  p_dest_label text, p_dest_lat double precision, p_dest_lng double precision,
  p_tariff_id text, p_preferences text[], p_payment_type text
)
returns void
language plpgsql
immutable
as $$
begin
  if char_length(trim(coalesce(p_passenger_name, ''))) < 1 then
    raise exception 'bad_name';
  end if;
  if public._clean_phone(p_passenger_phone) !~ '^\+?[0-9]{9,15}$' then
    raise exception 'bad_phone';
  end if;
  if char_length(trim(coalesce(p_pickup_label, ''))) < 1
     or char_length(trim(coalesce(p_dest_label, ''))) < 1 then
    raise exception 'bad_address';
  end if;
  if not public._in_pickup_area(p_pickup_lat, p_pickup_lng) then
    raise exception 'pickup_outside_area';
  end if;
  if not public._in_country(p_dest_lat, p_dest_lng) then
    raise exception 'destination_outside_area';
  end if;
  if not (p_tariff_id = any (public._tariff_ids())) then
    raise exception 'bad_tariff';
  end if;
  if not (coalesce(p_preferences, '{}') <@ array['child_seat', 'pet', 'ac', 'silent', 'trunk']) then
    raise exception 'bad_preferences';
  end if;
  -- Оплата картой появится после договора с платёжной системой.
  if p_payment_type not in ('cash', 'qr') then
    raise exception 'bad_payment_type';
  end if;
end;
$$;

-- JSON с данными водителя для пассажира (без лишнего).
create or replace function public._driver_public_json(p_driver_id uuid, p_with_location boolean)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'name', p.full_name,
    'phone', p.phone,
    'car_model', d.car_model,
    'car_color', d.car_color,
    'plate_number', d.plate_number,
    'trips_count', (select count(*) from public.orders o
                     where o.driver_id = d.id and o.status = 'completed'),
    'rating', (select round(avg(o.rating)::numeric, 1) from public.orders o
                where o.driver_id = d.id and o.rating is not null),
    'lat', case when p_with_location then d.lat end,
    'lng', case when p_with_location then d.lng end,
    'heading', case when p_with_location then d.heading end
  )
  from public.drivers d
  join public.profiles p on p.id = d.id
  where d.id = p_driver_id;
$$;

-- =====================================================================
-- ПАССАЖИР
-- =====================================================================

create or replace function public.create_order(
  p_passenger_name text,
  p_passenger_phone text,
  p_pickup_label text,
  p_pickup_lat double precision,
  p_pickup_lng double precision,
  p_dest_label text,
  p_dest_lat double precision,
  p_dest_lng double precision,
  p_tariff_id text,
  p_preferences text[],
  p_price int,
  p_distance_m int,
  p_duration_s int,
  p_payment_type text,
  p_cash_change text default null,
  p_comment text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('passenger');
  v_min int;
  v_id uuid;
begin
  perform public._validate_order_input(
    p_passenger_name, p_passenger_phone, p_pickup_label, p_pickup_lat, p_pickup_lng,
    p_dest_label, p_dest_lat, p_dest_lng, p_tariff_id, p_preferences, p_payment_type);

  -- Не больше 6 заказов в час с одного аккаунта (защита от спама).
  if (select count(*) from public.orders
       where passenger_id = v_uid and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'too_many_orders';
  end if;

  perform public._expire_old_orders();

  v_min := public._min_price(
    p_tariff_id,
    public._distance_m(p_pickup_lat, p_pickup_lng, p_dest_lat, p_dest_lng) / 1000.0,
    coalesce(p_preferences, '{}'));

  begin
    insert into public.orders (
      passenger_id, source, created_by, passenger_name, passenger_phone,
      pickup_label, pickup_lat, pickup_lng, dest_label, dest_lat, dest_lng,
      tariff_id, preferences, price, distance_m, duration_s,
      payment_type, cash_change, comment
    ) values (
      v_uid, 'app', v_uid, left(trim(p_passenger_name), 80), public._clean_phone(p_passenger_phone),
      left(trim(p_pickup_label), 200), p_pickup_lat, p_pickup_lng,
      left(trim(p_dest_label), 200), p_dest_lat, p_dest_lng,
      p_tariff_id, coalesce(p_preferences, '{}'),
      least(100000, greatest(coalesce(p_price, 0), v_min)),
      least(2000000, greatest(0, coalesce(p_distance_m, 0))),
      least(200000, greatest(0, coalesce(p_duration_s, 0))),
      p_payment_type,
      case when p_payment_type = 'cash' then p_cash_change end,
      nullif(left(trim(coalesce(p_comment, '')), 300), '')
    )
    returning id into v_id;
  exception when unique_violation then
    raise exception 'already_has_active_order';
  end;

  -- Запомним имя и телефон в профиле для следующих заказов.
  update public.profiles
     set full_name = left(trim(p_passenger_name), 80),
         phone = public._clean_phone(p_passenger_phone)
   where id = v_uid;

  return v_id;
end;
$$;

-- Текущий заказ пассажира (или конкретный по id) со статусом и машиной.
create or replace function public.passenger_order(p_order_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('passenger');
  o public.orders;
begin
  perform public._expire_old_orders();

  if p_order_id is not null then
    select * into o from public.orders where id = p_order_id and passenger_id = v_uid;
  else
    select * into o from public.orders
     where passenger_id = v_uid
       and status in ('searching', 'accepted', 'arrived', 'in_progress')
     order by created_at desc limit 1;
  end if;

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', o.id,
    'status', o.status,
    'cancelled_by', o.cancelled_by,
    'price', o.price,
    'tariff_id', o.tariff_id,
    'payment_type', o.payment_type,
    'pickup_label', o.pickup_label,
    'pickup_lat', o.pickup_lat,
    'pickup_lng', o.pickup_lng,
    'dest_label', o.dest_label,
    'dest_lat', o.dest_lat,
    'dest_lng', o.dest_lng,
    'distance_m', o.distance_m,
    'duration_s', o.duration_s,
    'rating', o.rating,
    'created_at', o.created_at,
    'driver', case when o.driver_id is not null then
      public._driver_public_json(
        o.driver_id, o.status in ('accepted', 'arrived', 'in_progress'))
    end
  );
end;
$$;

create or replace function public.cancel_my_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('passenger');
begin
  update public.orders
     set status = 'cancelled', cancelled_by = 'passenger', finished_at = now()
   where id = p_order_id and passenger_id = v_uid
     and status in ('searching', 'accepted', 'arrived');
  if not found then
    raise exception 'cannot_cancel';
  end if;
end;
$$;

create or replace function public.rate_order(p_order_id uuid, p_rating int, p_tip int default 0)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('passenger');
begin
  if p_rating not between 1 and 5 then
    raise exception 'bad_rating';
  end if;
  update public.orders
     set rating = p_rating, tip = least(10000, greatest(0, coalesce(p_tip, 0)))
   where id = p_order_id and passenger_id = v_uid
     and status = 'completed' and rating is null;
end;
$$;

-- История поездок пассажира (последние 20).
create or replace function public.passenger_history()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb)
  from (
    select o.id, o.created_at, o.status, o.pickup_label, o.dest_label, o.price,
           o.tariff_id, o.payment_type, o.rating
      from public.orders o
     where o.passenger_id = auth.uid()
       and public._my_role() = 'passenger'
     order by o.created_at desc
     limit 20
  ) x;
$$;

-- =====================================================================
-- ВОДИТЕЛЬ
-- =====================================================================

-- Полный JSON заказа (для водителя этого заказа и диспетчера).
create or replace function public._order_full_json(o public.orders)
returns jsonb
language sql
stable
as $$
  select to_jsonb(o) - 'created_by';
$$;

create or replace function public.driver_me()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('driver');
  v_result jsonb;
  o public.orders;
begin
  select jsonb_build_object(
           'id', d.id, 'full_name', p.full_name, 'phone', p.phone,
           'car_model', d.car_model, 'car_color', d.car_color,
           'plate_number', d.plate_number, 'tariff_ids', d.tariff_ids,
           'is_active', d.is_active, 'is_online', d.is_online)
    into v_result
    from public.drivers d join public.profiles p on p.id = d.id
   where d.id = v_uid;

  if v_result is null then
    raise exception 'driver_not_found';
  end if;

  select * into o from public.orders
   where driver_id = v_uid and status in ('accepted', 'arrived', 'in_progress')
   limit 1;

  return v_result || jsonb_build_object(
    'active_order', case when found then public._order_full_json(o) end,
    'today_completed', (select count(*) from public.orders
                         where driver_id = v_uid and status = 'completed'
                           and finished_at > date_trunc('day', now())),
    -- Заработок водителя: 80% от цены поездки плюс чаевые.
    'today_earned', (select coalesce(sum(price - public._org_fee(price) + tip), 0)
                      from public.orders
                      where driver_id = v_uid and status = 'completed'
                        and finished_at > date_trunc('day', now())),
    'today_org_fee', (select coalesce(sum(public._org_fee(price)), 0) from public.orders
                       where driver_id = v_uid and status = 'completed'
                         and finished_at > date_trunc('day', now()))
  );
end;
$$;

create or replace function public.driver_set_online(p_online boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('driver');
begin
  update public.drivers
     set is_online = p_online and is_active
   where id = v_uid;
  if p_online and not (select is_active from public.drivers where id = v_uid) then
    raise exception 'driver_blocked';
  end if;
end;
$$;

create or replace function public.driver_update_location(
  p_lat double precision, p_lng double precision, p_heading real default 0
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('driver');
begin
  if not public._in_country(p_lat, p_lng) then
    raise exception 'bad_location';
  end if;
  update public.drivers
     set lat = p_lat, lng = p_lng,
         heading = coalesce(p_heading, 0)::real,
         location_updated_at = now()
   where id = v_uid;
end;
$$;

-- Свободные заказы для водителя (без телефона пассажира — он виден только
-- после того, как водитель принял заказ).
create or replace function public.driver_open_orders()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('driver');
  d public.drivers;
begin
  select * into d from public.drivers where id = v_uid;
  if not found then
    raise exception 'driver_not_found';
  end if;
  if not d.is_active or not d.is_online then
    return '[]'::jsonb;
  end if;

  perform public._expire_old_orders();

  return coalesce((
    select jsonb_agg(x order by x.created_at)
    from (
      select o.id, o.created_at, o.pickup_label, o.pickup_lat, o.pickup_lng,
             o.dest_label, o.dest_lat, o.dest_lng, o.tariff_id, o.preferences,
             o.price, o.distance_m, o.duration_s, o.payment_type, o.cash_change,
             o.comment, o.source,
             case when d.lat is not null then
               round(public._distance_m(d.lat, d.lng, o.pickup_lat, o.pickup_lng))
             end as distance_to_pickup_m
        from public.orders o
       where o.status = 'searching'
         and o.tariff_id = any (d.tariff_ids)
       order by o.created_at
       limit 30
    ) x
  ), '[]'::jsonb);
end;
$$;

create or replace function public.driver_accept_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('driver');
  d public.drivers;
begin
  select * into d from public.drivers where id = v_uid;
  if not found then
    raise exception 'driver_not_found';
  end if;
  if not d.is_active then
    raise exception 'driver_blocked';
  end if;
  if not d.is_online then
    raise exception 'driver_offline';
  end if;

  begin
    update public.orders
       set status = 'accepted', driver_id = v_uid, accepted_at = now()
     where id = p_order_id and status = 'searching'
       and tariff_id = any (d.tariff_ids);
  exception when unique_violation then
    raise exception 'driver_busy';
  end;
  if not found then
    raise exception 'order_taken';
  end if;
end;
$$;

-- Следующий шаг поездки: принят → на месте → в пути → завершён.
create or replace function public.driver_advance_order(p_order_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('driver');
  v_from text;
begin
  v_from := case p_status
              when 'arrived' then 'accepted'
              when 'in_progress' then 'arrived'
              when 'completed' then 'in_progress'
            end;
  if v_from is null then
    raise exception 'bad_status';
  end if;

  update public.orders
     set status = p_status,
         arrived_at = case when p_status = 'arrived' then now() else arrived_at end,
         started_at = case when p_status = 'in_progress' then now() else started_at end,
         finished_at = case when p_status = 'completed' then now() else finished_at end
   where id = p_order_id and driver_id = v_uid and status = v_from;
  if not found then
    raise exception 'bad_transition';
  end if;
end;
$$;

-- Водитель отказывается от уже принятого заказа — заказ снова ищет машину.
create or replace function public.driver_release_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('driver');
begin
  update public.orders
     set status = 'searching', driver_id = null, accepted_at = null, arrived_at = null
   where id = p_order_id and driver_id = v_uid and status in ('accepted', 'arrived');
  if not found then
    raise exception 'cannot_release';
  end if;
end;
$$;

-- =====================================================================
-- ДИСПЕТЧЕР
-- =====================================================================

create or replace function public.dispatcher_overview()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public._require_role('dispatcher');
  perform public._expire_old_orders();

  return jsonb_build_object(
    'orders', coalesce((
      select jsonb_agg(public._order_full_json(o) order by o.created_at desc)
        from public.orders o
       where o.status in ('searching', 'accepted', 'arrived', 'in_progress')
          or o.created_at > now() - interval '24 hours'
    ), '[]'::jsonb),
    'drivers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', d.id, 'full_name', p.full_name, 'phone', p.phone,
               'car_model', d.car_model, 'car_color', d.car_color,
               'plate_number', d.plate_number, 'tariff_ids', d.tariff_ids,
               'is_active', d.is_active,
               'is_online', d.is_online,
               'gps_fresh', coalesce(d.location_updated_at > now() - interval '2 minutes', false),
               'lat', d.lat, 'lng', d.lng, 'heading', d.heading,
               'location_updated_at', d.location_updated_at,
               'active_order_id', (select o.id from public.orders o
                                    where o.driver_id = d.id
                                      and o.status in ('accepted', 'arrived', 'in_progress')
                                    limit 1),
               'today_completed', (select count(*) from public.orders o
                                    where o.driver_id = d.id and o.status = 'completed'
                                      and o.finished_at > date_trunc('day', now()))
             ) order by p.full_name)
        from public.drivers d join public.profiles p on p.id = d.id
    ), '[]'::jsonb),
    'stats', jsonb_build_object(
      'today_orders', (select count(*) from public.orders
                        where created_at > date_trunc('day', now())),
      'today_completed', (select count(*) from public.orders
                           where status = 'completed'
                             and finished_at > date_trunc('day', now())),
      'today_revenue', (select coalesce(sum(price), 0) from public.orders
                         where status = 'completed'
                           and finished_at > date_trunc('day', now())),
      -- 20% службе, 80% водителям (чаевые целиком водителям).
      'today_org_fee', (select coalesce(sum(public._org_fee(price)), 0) from public.orders
                         where status = 'completed'
                           and finished_at > date_trunc('day', now())),
      'today_drivers_share', (select coalesce(sum(price - public._org_fee(price) + tip), 0)
                               from public.orders
                               where status = 'completed'
                                 and finished_at > date_trunc('day', now()))
    )
  );
end;
$$;

-- Заказ, принятый по телефону.
create or replace function public.dispatcher_create_order(
  p_passenger_name text,
  p_passenger_phone text,
  p_pickup_label text,
  p_pickup_lat double precision,
  p_pickup_lng double precision,
  p_dest_label text,
  p_dest_lat double precision,
  p_dest_lng double precision,
  p_tariff_id text,
  p_preferences text[],
  p_price int,
  p_distance_m int,
  p_duration_s int,
  p_payment_type text,
  p_comment text default null,
  p_driver_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public._require_role('dispatcher');
  v_id uuid;
begin
  perform public._validate_order_input(
    p_passenger_name, p_passenger_phone, p_pickup_label, p_pickup_lat, p_pickup_lng,
    p_dest_label, p_dest_lat, p_dest_lng, p_tariff_id, p_preferences, p_payment_type);

  insert into public.orders (
    passenger_id, source, created_by, passenger_name, passenger_phone,
    pickup_label, pickup_lat, pickup_lng, dest_label, dest_lat, dest_lng,
    tariff_id, preferences, price, distance_m, duration_s, payment_type, comment
  ) values (
    null, 'phone', v_uid, left(trim(p_passenger_name), 80), public._clean_phone(p_passenger_phone),
    left(trim(p_pickup_label), 200), p_pickup_lat, p_pickup_lng,
    left(trim(p_dest_label), 200), p_dest_lat, p_dest_lng,
    p_tariff_id, coalesce(p_preferences, '{}'),
    least(100000, greatest(0, coalesce(p_price, 0))),
    least(2000000, greatest(0, coalesce(p_distance_m, 0))),
    least(200000, greatest(0, coalesce(p_duration_s, 0))),
    p_payment_type, nullif(left(trim(coalesce(p_comment, '')), 300), '')
  )
  returning id into v_id;

  if p_driver_id is not null then
    perform public.dispatcher_assign_order(v_id, p_driver_id);
  end if;

  return v_id;
end;
$$;

-- Назначить (или переназначить) водителя вручную.
create or replace function public.dispatcher_assign_order(p_order_id uuid, p_driver_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public._require_role('dispatcher');

  if not exists (select 1 from public.drivers where id = p_driver_id and is_active) then
    raise exception 'driver_blocked';
  end if;

  begin
    update public.orders
       set status = 'accepted', driver_id = p_driver_id, accepted_at = now(), arrived_at = null
     where id = p_order_id and status in ('searching', 'accepted', 'arrived');
  exception when unique_violation then
    raise exception 'driver_busy';
  end;
  if not found then
    raise exception 'cannot_assign';
  end if;
end;
$$;

create or replace function public.dispatcher_cancel_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public._require_role('dispatcher');
  update public.orders
     set status = 'cancelled', cancelled_by = 'dispatcher', finished_at = now()
   where id = p_order_id and status in ('searching', 'accepted', 'arrived', 'in_progress');
  if not found then
    raise exception 'cannot_cancel';
  end if;
end;
$$;

create or replace function public.dispatcher_update_driver(
  p_driver_id uuid,
  p_is_active boolean,
  p_car_model text,
  p_car_color text,
  p_plate_number text,
  p_tariff_ids text[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public._require_role('dispatcher');
  if p_tariff_ids is null or cardinality(p_tariff_ids) = 0
     or not (p_tariff_ids <@ public._tariff_ids()) then
    raise exception 'bad_tariff';
  end if;
  update public.drivers
     set is_active = p_is_active,
         is_online = is_online and p_is_active,
         car_model = left(trim(p_car_model), 60),
         car_color = left(trim(coalesce(p_car_color, '')), 30),
         plate_number = upper(left(trim(p_plate_number), 15)),
         tariff_ids = p_tariff_ids
   where id = p_driver_id;
  if not found then
    raise exception 'driver_not_found';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Добавление водителя без сервера (для бесплатного хостинга GitHub Pages).
-- Запускается ТОЛЬКО вручную в Supabase → SQL Editor, из приложения
-- недоступна. Сначала создайте пользователя: Authentication → Users →
-- Add user → email «996XXXXXXXXX@driver.vput.kg» (номер водителя),
-- пароль, галочка Auto Confirm User. Затем, например:
--   select public.admin_make_driver('0700123456', 'Азамат Токтосунов',
--          'Toyota Camry', 'Белый', '01KG123ABC', array['economy','comfort']);
-- ---------------------------------------------------------------------
create or replace function public.admin_make_driver(
  p_phone text,
  p_full_name text,
  p_car_model text,
  p_car_color text,
  p_plate_number text,
  p_tariff_ids text[] default array['economy']
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_uid uuid;
begin
  if char_length(v_digits) = 10 and left(v_digits, 1) = '0' then
    v_digits := '996' || substr(v_digits, 2);
  end if;
  if char_length(v_digits) not between 9 and 15 then
    raise exception 'bad_phone';
  end if;
  if p_tariff_ids is null or cardinality(p_tariff_ids) = 0
     or not (p_tariff_ids <@ public._tariff_ids()) then
    raise exception 'bad_tariff';
  end if;
  select id into v_uid from auth.users where email = v_digits || '@driver.vput.kg';
  if v_uid is null then
    raise exception 'Сначала создайте пользователя %@driver.vput.kg в Authentication → Users', v_digits;
  end if;
  insert into public.profiles (id, role, full_name, phone)
  values (v_uid, 'driver', left(trim(p_full_name), 80), '+' || v_digits)
  on conflict (id) do update
    set role = 'driver', full_name = excluded.full_name, phone = excluded.phone;
  insert into public.drivers (id, car_model, car_color, plate_number, tariff_ids)
  values (v_uid, left(trim(p_car_model), 60), left(trim(coalesce(p_car_color, '')), 30),
          upper(left(trim(p_plate_number), 15)), p_tariff_ids)
  on conflict (id) do update
    set car_model = excluded.car_model, car_color = excluded.car_color,
        plate_number = excluded.plate_number, tariff_ids = excluded.tariff_ids;
  return v_uid;
end;
$$;

-- ---------------------------------------------------------------------
-- Права на функции. По умолчанию PostgreSQL разрешает вызывать функции
-- всем, поэтому сначала всё запрещаем, затем разрешаем только нужное и
-- только вошедшим пользователям (анонимный пассажир тоже «вошедший»).
-- ---------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.create_order(text, text, text, double precision, double precision, text,
                      double precision, double precision, text, text[], int, int, int,
                      text, text, text),
  public.passenger_order(uuid),
  public.cancel_my_order(uuid),
  public.rate_order(uuid, int, int),
  public.passenger_history(),
  public.driver_me(),
  public.driver_set_online(boolean),
  public.driver_update_location(double precision, double precision, real),
  public.driver_open_orders(),
  public.driver_accept_order(uuid),
  public.driver_advance_order(uuid, text),
  public.driver_release_order(uuid),
  public.dispatcher_overview(),
  public.dispatcher_create_order(text, text, text, double precision, double precision, text,
                                 double precision, double precision, text, text[], int, int,
                                 int, text, text, uuid),
  public.dispatcher_assign_order(uuid, uuid),
  public.dispatcher_cancel_order(uuid),
  public.dispatcher_update_driver(uuid, boolean, text, text, text, text[])
to authenticated;

-- Новые функции в будущем тоже не должны быть открыты по умолчанию.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
