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
    eligibility text NOT NULL DEFAULT 'eligible',
    ip_hash text NOT NULL,
    device_hash text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT whitelist_applications_referral_code_key UNIQUE (referral_code),
    CONSTRAINT whitelist_applications_wallet_format_check CHECK (wallet_address ~ '^0x[0-9a-f]{40}$'),
    CONSTRAINT whitelist_applications_email_format_check CHECK (email = lower(email) AND length(email) <= 254),
    CONSTRAINT whitelist_applications_x_username_format_check CHECK (x_username ~ '^[a-z0-9_]{1,15}$'),
    CONSTRAINT whitelist_applications_category_check CHECK (category IN ('trading-sim','aim-trainer','kart-arena')),
    CONSTRAINT whitelist_applications_referral_code_format_check CHECK (referral_code ~ '^[a-f0-9]{24}$'),
    CONSTRAINT whitelist_applications_referred_by_format_check CHECK (referred_by_code IS NULL OR referred_by_code ~ '^[a-f0-9]{24}$'),
    CONSTRAINT whitelist_applications_status_check CHECK (status IN ('pending_review','approved','rejected')),
    CONSTRAINT whitelist_applications_eligibility_check CHECK (eligibility IN ('eligible','duplicate'))
  )`,
  `ALTER TABLE whitelist_applications ADD COLUMN IF NOT EXISTS eligibility text NOT NULL DEFAULT 'eligible'`,
  `ALTER TABLE whitelist_applications ADD COLUMN IF NOT EXISTS ip_hash text`,
  `ALTER TABLE whitelist_applications ADD COLUMN IF NOT EXISTS device_hash text`,
  `UPDATE whitelist_applications SET ip_hash = 'legacy-' || id::text WHERE ip_hash IS NULL`,
  `ALTER TABLE whitelist_applications ALTER COLUMN ip_hash SET NOT NULL`,
  `CREATE TABLE IF NOT EXISTS whitelist_referrals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    inviter_application_id uuid NOT NULL REFERENCES whitelist_applications(id) ON DELETE CASCADE,
    invitee_application_id uuid NOT NULL REFERENCES whitelist_applications(id) ON DELETE CASCADE,
    inviter_code text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT whitelist_referrals_invitee_key UNIQUE (invitee_application_id)
  )`,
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
    wallet_address text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    revoked_at timestamptz
  )`,
  `ALTER TABLE whitelist_sessions DROP CONSTRAINT IF EXISTS whitelist_sessions_wallet_address_fkey`,
  `ALTER TABLE whitelist_applications DROP CONSTRAINT IF EXISTS whitelist_applications_email_key`,
  `ALTER TABLE whitelist_applications DROP CONSTRAINT IF EXISTS whitelist_applications_x_username_key`,
  `ALTER TABLE whitelist_applications DROP CONSTRAINT IF EXISTS whitelist_applications_wallet_address_key`,
  `DO $$
  BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM whitelist_applications WHERE category NOT IN ('trading-sim','aim-trainer','kart-arena')
    ) THEN
      ALTER TABLE whitelist_applications DROP CONSTRAINT IF EXISTS whitelist_applications_category_check;
      ALTER TABLE whitelist_applications ADD CONSTRAINT whitelist_applications_category_check CHECK (category IN ('trading-sim','aim-trainer','kart-arena'));
    END IF;
  END $$`,
  `ALTER TABLE whitelist_applications DROP CONSTRAINT IF EXISTS whitelist_applications_eligibility_check`,
  `ALTER TABLE whitelist_applications ADD CONSTRAINT whitelist_applications_eligibility_check CHECK (eligibility IN ('eligible','duplicate'))`,
  `CREATE INDEX IF NOT EXISTS whitelist_applications_referred_by_idx ON whitelist_applications (referred_by_code)`,
  `CREATE INDEX IF NOT EXISTS whitelist_applications_eligibility_idx ON whitelist_applications (eligibility)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS whitelist_applications_eligible_email_uidx ON whitelist_applications (email) WHERE eligibility = 'eligible'`,
  `CREATE UNIQUE INDEX IF NOT EXISTS whitelist_applications_eligible_x_username_uidx ON whitelist_applications (x_username) WHERE eligibility = 'eligible'`,
  `CREATE UNIQUE INDEX IF NOT EXISTS whitelist_applications_eligible_wallet_uidx ON whitelist_applications (wallet_address) WHERE eligibility = 'eligible'`,
  `CREATE UNIQUE INDEX IF NOT EXISTS whitelist_applications_eligible_ip_uidx ON whitelist_applications (ip_hash) WHERE eligibility = 'eligible'`,
  `CREATE UNIQUE INDEX IF NOT EXISTS whitelist_applications_eligible_device_uidx ON whitelist_applications (device_hash) WHERE eligibility = 'eligible' AND device_hash IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS whitelist_referrals_inviter_idx ON whitelist_referrals (inviter_application_id)`,
  `CREATE INDEX IF NOT EXISTS whitelist_sessions_wallet_idx ON whitelist_sessions (wallet_address)`,
]

const pool = new Pool({ connectionString })
try {
  for (const statement of statements) await pool.query(statement)
  console.log(`Applied ${statements.length} whitelist schema statements.`)
} finally {
  await pool.end()
}
