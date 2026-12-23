-- Bicci — Schema Oficial V1 (Supabase / PostgreSQL + RLS)
-- 10 tabelas com isolamento por family_id

create table if not exists families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists users_profile (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  family_id uuid not null references families(id) on delete cascade,
  role text not null check (role in ('parent', 'child')),
  display_name text not null,
  avatar_url text,
  theme text not null default 'florenca' check (theme in ('florenca', 'fintech', 'royal', 'areia')),
  pin_hash text,
  created_at timestamptz not null default now()
);

create table if not exists child_accounts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  child_user_id uuid not null references users_profile(id) on delete cascade,
  balance_mode text not null default 'full' check (balance_mode in ('full', 'accumulative')),
  base_allowance numeric(10,2) not null default 100.00,
  cycle_type text not null default 'monthly' check (cycle_type in ('weekly', 'biweekly', 'monthly')),
  cycle_close_day integer not null default 1,
  allow_negative boolean not null default false,
  bonus_cap numeric(10,2),
  savings_interest_rate numeric(5,2) not null default 5.00,
  savings_balance numeric(10,2) not null default 0.00,
  points_balance integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists shortcuts (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families(id) on delete cascade,
  child_account_id uuid references child_accounts(id) on delete cascade,
  type text not null check (type in ('bonus', 'penalty', 'combo', 'privilege')),
  title text not null,
  amount numeric(10,2) not null default 0.00,
  points_value integer not null default 0,
  streak_rule_json jsonb,
  active boolean not null default true,
  sort_order integer not null default 0
);

create table if not exists cycles (
  id uuid primary key default gen_random_uuid(),
  child_account_id uuid not null references child_accounts(id) on delete cascade,
  start_date timestamptz not null default now(),
  end_date timestamptz,
  closed_at timestamptz,
  closing_balance numeric(10,2),
  total_bonus numeric(10,2) not null default 0.00,
  total_penalty numeric(10,2) not null default 0.00,
  payout_action text check (payout_action in ('paid', 'carried_over', 'moved_to_savings'))
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  child_account_id uuid not null references child_accounts(id) on delete cascade,
  cycle_id uuid references cycles(id) on delete set null,
  type text not null check (type in ('bonus', 'penalty', 'combo', 'spend', 'advance', 'savings_transfer', 'interest', 'reversal', 'points_earn', 'points_redeem')),
  title text not null,
  amount numeric(10,2) not null default 0.00,
  points_delta integer not null default 0,
  created_by_user_id uuid references users_profile(id),
  reversed_tx_id uuid references transactions(id),
  child_explanation text,
  created_at timestamptz not null default now()
);

create table if not exists bonus_requests (
  id uuid primary key default gen_random_uuid(),
  child_account_id uuid not null references child_accounts(id) on delete cascade,
  shortcut_id uuid references shortcuts(id) on delete set null,
  title text not null,
  requested_amount numeric(10,2) not null,
  approved_amount numeric(10,2),
  extra_bonus_amount numeric(10,2) not null default 0.00,
  status text not null default 'pending' check (status in ('pending', 'approved', 'partial', 'rejected')),
  evidence_photo_url text,
  child_note text,
  parent_reason text,
  reviewed_by_user_id uuid references users_profile(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists savings_goals (
  id uuid primary key default gen_random_uuid(),
  child_account_id uuid not null references child_accounts(id) on delete cascade,
  title text not null,
  target_amount numeric(10,2) not null,
  current_amount numeric(10,2) not null default 0.00,
  completed_at timestamptz
);

create table if not exists challenges (
  id uuid primary key default gen_random_uuid(),
  child_account_id uuid not null references child_accounts(id) on delete cascade,
  title text not null,
  reward_amount numeric(10,2) not null default 0.00,
  reward_points integer not null default 0,
  due_date timestamptz,
  status text not null default 'active' check (status in ('active', 'completed', 'expired'))
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users_profile(id) on delete cascade,
  title text not null,
  body text not null,
  type text not null default 'info',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- Habilitar Row Level Security (RLS)
alter table families enable row level security;
alter table users_profile enable row level security;
alter table child_accounts enable row level security;
alter table shortcuts enable row level security;
alter table cycles enable row level security;
alter table transactions enable row level security;
alter table bonus_requests enable row level security;
alter table savings_goals enable row level security;
alter table challenges enable row level security;
alter table notifications enable row level security;
