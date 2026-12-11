-- =====================================================================
-- Квиз: схема для Supabase
-- Запуск: Supabase Dashboard -> SQL Editor -> New query -> вставить -> Run
-- Можно запускать повторно: таблицы и данные сохранятся, функции обновятся.
--
-- Таблицы закрыты полностью: сайт работает только через функции ниже.
--   Ведущий  — вошедший пользователь, видит и меняет только свои квизы.
--   Участник — без регистрации, по секретному токену из своего телефона;
--              правильные ответы ему не отдаются никогда.
-- =====================================================================

-- ---------- 1. ТАБЛИЦЫ ----------

create table if not exists public.quizzes (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references auth.users(id) on delete cascade,
  title            text not null check (length(trim(title)) > 0),
  join_code        text not null unique,
  content          jsonb not null,                       -- блоки и вопросы с ответами (см. src/lib/types.ts)
  rulings          jsonb not null default '{}'::jsonb,   -- решения ведущего по спорным ответам
  current_question text,                                 -- id вопроса из content
  rating           jsonb,                                -- не пусто = участники видят рейтинг
  created_at       timestamptz not null default now()
);
create index if not exists quizzes_owner on public.quizzes (owner_id);

-- Когда вопрос был открыт и до какого момента принимаются ответы
create table if not exists public.quiz_rounds (
  quiz_id     uuid not null references public.quizzes(id) on delete cascade,
  question_id text not null,
  opened_at   timestamptz not null,
  closes_at   timestamptz not null,
  primary key (quiz_id, question_id)
);

create table if not exists public.quiz_players (
  id         uuid primary key default gen_random_uuid(),
  quiz_id    uuid not null references public.quizzes(id) on delete cascade,
  token      uuid not null unique default gen_random_uuid(),
  name       text not null check (length(trim(name)) between 1 and 30),
  avatar     text not null check (length(avatar) between 1 and 16),
  can_rejoin boolean not null default false,             -- ведущий разрешил войти заново под этим именем
  last_seen  timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists quiz_players_quiz on public.quiz_players (quiz_id);

create table if not exists public.quiz_answers (
  quiz_id     uuid not null references public.quizzes(id) on delete cascade,
  question_id text not null,
  player_id   uuid not null references public.quiz_players(id) on delete cascade,
  vals        jsonb not null,
  final       boolean not null default false,            -- true = нажал «Отправить», менять нельзя
  answered_at timestamptz not null default now(),
  primary key (quiz_id, question_id, player_id)
);

alter table public.quizzes      enable row level security;
alter table public.quiz_rounds  enable row level security;
alter table public.quiz_players enable row level security;
alter table public.quiz_answers enable row level security;
revoke all on public.quizzes, public.quiz_rounds, public.quiz_players, public.quiz_answers
  from public, anon, authenticated;

-- ---------- 2. ВНУТРЕННИЕ ФУНКЦИИ ----------

-- Имя в сравнимом виде: без лишних пробелов, без регистра, ё = е
create or replace function public.quiz_name_key(p_name text) returns text
language sql immutable set search_path = public as $$
  select translate(lower(regexp_replace(btrim(p_name), '\s+', ' ', 'g')), 'ё', 'е');
$$;

create unique index if not exists quiz_players_name on public.quiz_players (quiz_id, public.quiz_name_key(name));

-- Пускает дальше только владельца квиза
create or replace function public.quiz_check_owner(p_quiz uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from quizzes where id = p_quiz and owner_id = auth.uid()) then
    raise exception 'Квиз не найден или создан другим аккаунтом';
  end if;
end $$;

-- Вопрос из content вместе с номером и блоком
create or replace function public.quiz_find_question(p_content jsonb, p_question text) returns jsonb
language sql immutable set search_path = public as $$
  select q.item || jsonb_build_object(
    'number', q.ord, 'blockTitle', b.item->>'title', 'blockCount', jsonb_array_length(b.item->'questions'))
  from jsonb_array_elements(p_content->'blocks') as b(item),
       jsonb_array_elements(b.item->'questions') with ordinality as q(item, ord)
  where q.item->>'id' = p_question
  limit 1;
$$;

-- ---------- 3. УЧАСТНИК (без регистрации) ----------

-- Экран входа и общий экран: название, кто уже вошёл, рейтинг (если открыт)
create or replace function public.quiz_lobby(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'title', q.title,
    'rating', q.rating,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object('name', p.name, 'avatar', p.avatar) order by p.created_at)
      from quiz_players p where p.quiz_id = q.id), '[]'::jsonb))
  from quizzes q where q.join_code = p_code;
$$;

create or replace function public.quiz_join(p_code text, p_name text, p_avatar text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_quiz  uuid;
  v_same  quiz_players%rowtype;
  v_token uuid;
begin
  -- блокируем квиз, чтобы одновременные входы не обошли проверки
  select id into v_quiz from quizzes where join_code = p_code for update;
  if v_quiz is null then raise exception 'Квиз не найден. Проверь ссылку'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Напиши своё имя'; end if;
  if length(trim(p_name)) > 30 then raise exception 'Слишком длинное имя'; end if;

  select * into v_same from quiz_players
  where quiz_id = v_quiz and quiz_name_key(name) = quiz_name_key(p_name);
  if found then
    if not v_same.can_rejoin then
      raise exception 'Имя «%» уже занято. Если это ты, попроси ведущего пустить тебя заново', v_same.name;
    end if;
    update quiz_players
    set token = gen_random_uuid(), can_rejoin = false, avatar = p_avatar, last_seen = now()
    where id = v_same.id returning token into v_token;
    return v_token;
  end if;

  if (select count(*) from quiz_players where quiz_id = v_quiz) >= 50 then
    raise exception 'В квизе уже слишком много участников';
  end if;
  insert into quiz_players (quiz_id, name, avatar) values (v_quiz, trim(p_name), p_avatar)
  returning token into v_token;
  return v_token;
end $$;

-- Всё, что нужно телефону участника. Вызывается раз в секунду.
-- Возвращает null, если токен больше не действует.
create or replace function public.quiz_me(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_me     quiz_players%rowtype;
  v_quiz   quizzes%rowtype;
  v_round  quiz_rounds%rowtype;
  v_answer quiz_answers%rowtype;
  v_q      jsonb;
  v_public jsonb;
begin
  select * into v_me from quiz_players where token = p_token;
  if not found then return null; end if;
  if v_me.last_seen < now() - interval '5 seconds' then
    update quiz_players set last_seen = now() where id = v_me.id;
  end if;

  select * into v_quiz from quizzes where id = v_me.quiz_id;
  v_q := quiz_find_question(v_quiz.content, v_quiz.current_question);

  if v_q is not null then
    select * into v_round from quiz_rounds where quiz_id = v_quiz.id and question_id = v_quiz.current_question;
    select * into v_answer from quiz_answers
    where quiz_id = v_quiz.id and question_id = v_quiz.current_question and player_id = v_me.id;

    v_public := jsonb_build_object(
      'id', v_q->'id', 'kind', v_q->'kind', 'number', v_q->'number',
      'blockTitle', v_q->'blockTitle', 'blockCount', v_q->'blockCount');
    -- Варианты отдаём только после старта таймера и только явно перечисленные поля:
    -- correct, pairs и accept участнику уходить не должны
    if v_round.opened_at is not null then
      v_public := v_public || jsonb_build_object(
        'options', v_q->'options', 'left', v_q->'left', 'right', v_q->'right',
        'fieldLabels', (select jsonb_agg(coalesce(f->>'label', '') order by ord)
                        from jsonb_array_elements(v_q->'fields') with ordinality as t(f, ord)));
    end if;
  end if;

  return jsonb_build_object(
    'now', clock_timestamp(),
    'title', v_quiz.title,
    'me', jsonb_build_object('id', v_me.id, 'name', v_me.name, 'avatar', v_me.avatar),
    'question', v_public,
    'opensAt', v_round.opened_at,
    'closesAt', v_round.closes_at,
    'vals', v_answer.vals,
    'final', coalesce(v_answer.final, false),
    'rating', v_quiz.rating);
end $$;

-- Ответ участника. p_final = false — черновик: он сохраняется сам, пока человек печатает,
-- поэтому засчитывается, даже если «Отправить» не нажали.
-- Возвращает true, если ответ принят. 3 секунды после закрытия — запас на медленную сеть.
create or replace function public.quiz_answer(p_token uuid, p_question text, p_vals jsonb, p_final boolean)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_player quiz_players%rowtype;
  v_closes timestamptz;
  v_rows   int;
begin
  select * into v_player from quiz_players where token = p_token;
  if not found then raise exception 'Ты больше не в игре. Войди заново'; end if;
  if jsonb_typeof(p_vals) is distinct from 'array' or length(p_vals::text) > 2000 then
    raise exception 'Слишком длинный ответ';
  end if;

  select closes_at into v_closes from quiz_rounds
  where quiz_id = v_player.quiz_id and question_id = p_question;
  if v_closes is null or clock_timestamp() > v_closes + interval '3 seconds' then return false; end if;

  insert into quiz_answers as a (quiz_id, question_id, player_id, vals, final, answered_at)
  values (v_player.quiz_id, p_question, v_player.id, p_vals, p_final, least(clock_timestamp(), v_closes))
  on conflict (quiz_id, question_id, player_id) do update
  set vals = excluded.vals,
      final = excluded.final,
      -- время меняется только вместе с ответом: оно нужно для бонуса за скорость
      answered_at = case when a.vals = excluded.vals then a.answered_at else excluded.answered_at end
  where not a.final;
  get diagnostics v_rows = row_count;
  return v_rows > 0;
end $$;

-- ---------- 4. ВЕДУЩИЙ (вошедший пользователь) ----------

create or replace function public.quiz_list() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'title', q.title, 'code', q.join_code,
    'blocks', jsonb_array_length(q.content->'blocks'),
    'questions', (select coalesce(sum(jsonb_array_length(b->'questions')), 0)
                  from jsonb_array_elements(q.content->'blocks') b),
    'players', (select count(*) from quiz_players p where p.quiz_id = q.id)
  ) order by q.created_at desc), '[]'::jsonb)
  from quizzes q where q.owner_id = auth.uid();
$$;

create or replace function public.quiz_create(p_title text, p_content jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id   uuid;
  v_code text;
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;
  if jsonb_typeof(p_content->'blocks') is distinct from 'array' then raise exception 'В квизе нет блоков'; end if;
  if length(p_content::text) > 500000 then raise exception 'Слишком большой квиз'; end if;
  if (select count(*) from quizzes where owner_id = auth.uid()) >= 30 then
    raise exception 'Можно создать не более 30 квизов';
  end if;
  loop
    v_code := lpad(floor(random() * 1000000)::int::text, 6, '0');
    exit when not exists (select 1 from quizzes where join_code = v_code);
  end loop;
  insert into quizzes (owner_id, title, join_code, content)
  values (auth.uid(), trim(p_title), v_code, p_content) returning id into v_id;
  return v_id;
end $$;

create or replace function public.quiz_delete(p_quiz uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  delete from quizzes where id = p_quiz;
end $$;

-- Полное состояние игры для экрана ведущего
create or replace function public.quiz_host(p_quiz uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  return (
    select jsonb_build_object(
      'now', clock_timestamp(),
      'id', q.id, 'title', q.title, 'code', q.join_code,
      'content', q.content, 'rulings', q.rulings,
      'current', q.current_question, 'rating', q.rating,
      'rounds', coalesce((
        select jsonb_object_agg(r.question_id, jsonb_build_object('opensAt', r.opened_at, 'closesAt', r.closes_at))
        from quiz_rounds r where r.quiz_id = q.id), '{}'::jsonb),
      'players', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id, 'name', p.name, 'avatar', p.avatar, 'canRejoin', p.can_rejoin,
          'online', p.last_seen > now() - interval '15 seconds') order by p.created_at)
        from quiz_players p where p.quiz_id = q.id), '[]'::jsonb),
      'answers', coalesce((
        select jsonb_agg(jsonb_build_object(
          'questionId', a.question_id, 'playerId', a.player_id,
          'vals', a.vals, 'final', a.final, 'at', a.answered_at) order by a.answered_at)
        from quiz_answers a where a.quiz_id = q.id), '[]'::jsonb))
    from quizzes q where q.id = p_quiz);
end $$;

-- Показать участникам «Вопрос N, приготовься». Предыдущий вопрос закрывается, рейтинг прячется.
create or replace function public.quiz_show(p_quiz uuid, p_question text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  if not exists (select 1 from quizzes
                 where id = p_quiz and quiz_find_question(content, p_question) is not null) then
    raise exception 'Вопрос не найден';
  end if;
  update quiz_rounds set closes_at = clock_timestamp()
  where quiz_id = p_quiz and question_id <> p_question and closes_at > clock_timestamp();
  update quizzes set current_question = p_question, rating = null where id = p_quiz;
end $$;

-- Старт таймера для текущего вопроса. Повторное нажатие уже идущий таймер не сбрасывает.
create or replace function public.quiz_start(p_quiz uuid, p_question text, p_seconds int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  if p_seconds not between 5 and 3600 then raise exception 'Время: от 5 секунд до часа'; end if;
  if not exists (select 1 from quizzes where id = p_quiz and current_question = p_question) then
    raise exception 'Сначала открой этот вопрос';
  end if;
  insert into quiz_rounds (quiz_id, question_id, opened_at, closes_at)
  values (p_quiz, p_question, clock_timestamp(), clock_timestamp() + make_interval(secs => p_seconds))
  on conflict do nothing;
end $$;

-- Добавить время. Работает и после закрытия: приём откроется снова.
create or replace function public.quiz_extend(p_quiz uuid, p_question text, p_seconds int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  if p_seconds not between 5 and 3600 then raise exception 'Время: от 5 секунд до часа'; end if;
  update quiz_rounds
  set closes_at = greatest(closes_at, clock_timestamp()) + make_interval(secs => p_seconds)
  where quiz_id = p_quiz and question_id = p_question;
end $$;

create or replace function public.quiz_close(p_quiz uuid, p_question text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  update quiz_rounds set closes_at = least(closes_at, clock_timestamp())
  where quiz_id = p_quiz and question_id = p_question;
end $$;

-- Решение по спорному ответу: сразу для всех, кто написал то же самое.
-- p_field — номер поля в вопросе (с 0), p_key — ответ в сравнимом виде, p_verdict null — отменить решение.
create or replace function public.quiz_rule(
  p_quiz uuid, p_question text, p_field int, p_key text, p_verdict boolean
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id text := p_question || '#' || p_field;
begin
  perform quiz_check_owner(p_quiz);
  update quizzes
  set rulings = case
    when p_verdict is null then rulings || jsonb_build_object(v_id, coalesce(rulings->v_id, '{}'::jsonb) - p_key)
    else rulings || jsonb_build_object(v_id,
           coalesce(rulings->v_id, '{}'::jsonb) || jsonb_build_object(p_key, p_verdict))
  end
  where id = p_quiz;
end $$;

-- Открыть участникам рейтинг (готовая таблица) или спрятать его (null)
create or replace function public.quiz_set_rating(p_quiz uuid, p_rating jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  update quizzes set rating = case when jsonb_typeof(p_rating) = 'null' then null else p_rating end
  where id = p_quiz;
end $$;

-- Начать игру с нуля: убрать участников, ответы и таймеры. Вопросы и решения по ответам остаются.
create or replace function public.quiz_reset(p_quiz uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  delete from quiz_players where quiz_id = p_quiz;
  delete from quiz_rounds  where quiz_id = p_quiz;
  update quizzes set current_question = null, rating = null where id = p_quiz;
end $$;

create or replace function public.quiz_kick(p_quiz uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  delete from quiz_players where id = p_player and quiz_id = p_quiz;
end $$;

-- Участник сменил телефон или закрыл вкладку инкогнито: разрешить войти под тем же именем, баллы сохранятся
create or replace function public.quiz_allow_rejoin(p_quiz uuid, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform quiz_check_owner(p_quiz);
  update quiz_players set can_rejoin = true where id = p_player and quiz_id = p_quiz;
end $$;

-- ---------- 5. ПРАВА НА ВЫЗОВ ----------

revoke execute on function
  public.quiz_name_key(text), public.quiz_check_owner(uuid), public.quiz_find_question(jsonb, text),
  public.quiz_lobby(text), public.quiz_join(text, text, text), public.quiz_me(uuid),
  public.quiz_answer(uuid, text, jsonb, boolean),
  public.quiz_list(), public.quiz_create(text, jsonb), public.quiz_delete(uuid), public.quiz_host(uuid),
  public.quiz_show(uuid, text), public.quiz_start(uuid, text, int), public.quiz_extend(uuid, text, int),
  public.quiz_close(uuid, text), public.quiz_rule(uuid, text, int, text, boolean),
  public.quiz_set_rating(uuid, jsonb), public.quiz_reset(uuid), public.quiz_kick(uuid, uuid),
  public.quiz_allow_rejoin(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  public.quiz_lobby(text), public.quiz_join(text, text, text), public.quiz_me(uuid),
  public.quiz_answer(uuid, text, jsonb, boolean)
to anon, authenticated;

grant execute on function
  public.quiz_list(), public.quiz_create(text, jsonb), public.quiz_delete(uuid), public.quiz_host(uuid),
  public.quiz_show(uuid, text), public.quiz_start(uuid, text, int), public.quiz_extend(uuid, text, int),
  public.quiz_close(uuid, text), public.quiz_rule(uuid, text, int, text, boolean),
  public.quiz_set_rating(uuid, jsonb), public.quiz_reset(uuid), public.quiz_kick(uuid, uuid),
  public.quiz_allow_rejoin(uuid, uuid)
to authenticated;
