import { Pool } from 'pg'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  console.error('DATABASE_URL is required')
  process.exit(1)
}

const statements = [
  `CREATE TABLE IF NOT EXISTS whitelist_applications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL,
    x_username text NOT NULL,
    wallet_address text NOT NULL,
    category text NOT NULL,
    referral_code text NOT NULL,
    referred_by_code text,
    follow_clicked boolean NOT NULL DEFAULT false,
    status text NOT NULL DEFAULT 'pending_review',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT whitelist_applications_email_key UNIQUE (email),
    CONSTRAINT whitelist_applications_x_username_key UNIQUE (x_username),
    CONSTRAINT whitelist_applications_wallet_address_key UNIQUE (wallet_address),
    CONSTRAINT whitelist_applications_referral_code_key UNIQUE (referral_code),
    CONSTRAINT whitelist_applications_wallet_format_check CHECK (wallet_address ~ '^0x[0-9a-f]{40}$'),
    CONSTRAINT whitelist_applications_email_format_check CHECK (email = lower(email) AND length(email) <= 254),
    CONSTRAINT whitelist_applications_x_username_format_check CHECK (x_username ~ '^[a-z0-9_]{1,15}$'),
    CONSTRAINT whitelist_applications_category_check CHECK (category IN ('basketball','kart-arena','football','io-arena','battle-arena','trading-sim','memory','aim-trainer','puzzle-versus','rhythm')),
    CONSTRAINT whitelist_applications_referral_code_format_check CHECK (referral_code ~ '^[a-f0-9]{24}$'),
    CONSTRAINT whitelist_applications_referred_by_format_check CHECK (referred_by_code IS NULL OR referred_by_code ~ '^[a-f0-9]{24}$'),
    CONSTRAINT whitelist_applications_status_check CHECK (status IN ('pending_review','approved','rejected'))
  )`,
  `CREATE INDEX IF NOT EXISTS whitelist_applications_referred_by_idx ON whitelist_applications (referred_by_code)`,
  `CREATE TABLE IF NOT EXISTS whitelist_referrals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    inviter_application_id uuid NOT NULL REFERENCES whitelist_applications(id) ON DELETE CASCADE,
    invitee_application_id uuid NOT NULL REFERENCES whitelist_applications(id) ON DELETE CASCADE,
    inviter_code text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT whitelist_referrals_invitee_key UNIQUE (invitee_application_id)
  )`,
  `CREATE INDEX IF NOT EXISTS whitelist_referrals_inviter_idx ON whitelist_referrals (inviter_application_id)`,
  `CREATE TABLE IF NOT EXISTS whitelist_wallet_challenges (
    wallet_address text PRIMARY KEY,
    nonce text NOT NULL UNIQUE,
    message text NOT NULL,
    purpose text NOT NULL DEFAULT 'session' CHECK (purpose IN ('session')),
    issued_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz
  )`,
  `CREATE TABLE IF NOT EXISTS whitelist_sessions (
    token_hash text PRIMARY KEY,
    wallet_address text NOT NULL REFERENCES whitelist_applications(wallet_address) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
  )`,
  `CREATE INDEX IF NOT EXISTS whitelist_sessions_wallet_idx ON whitelist_sessions (wallet_address)`,
]

const pool = new Pool({ connectionString })
try {
  for (const statement of statements) await pool.query(statement)
  console.log(`Applied ${statements.length} whitelist schema statements.`)
} finally {
  await pool.end()
}
