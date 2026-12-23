import { boolean, check, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const scoreBridgeLimits = pgTable('score_bridge_limits', {
  keyHash: text('key_hash').primaryKey(),
  windowStartedAt: timestamp('window_started_at', { withTimezone: true }).notNull().defaultNow(),
  requestCount: integer('request_count').notNull().default(0),
})

export const whitelistApplications = pgTable('whitelist_applications', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  xUsername: text('x_username').notNull(),
  walletAddress: text('wallet_address').notNull(),
  category: text('category').notNull(),
  referralCode: text('referral_code').notNull().unique('whitelist_applications_referral_code_key'),
  referredByCode: text('referred_by_code'),
  followClicked: boolean('follow_clicked').notNull().default(false),
  status: text('status').notNull().default('pending_review'),
  eligibility: text('eligibility').notNull().default('eligible'),
  ipHash: text('ip_hash').notNull(),
  deviceHash: text('device_hash'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check('whitelist_applications_wallet_format_check', sql`${table.walletAddress} ~ '^0x[0-9a-f]{40}$'`),
  check('whitelist_applications_x_username_format_check', sql`${table.xUsername} ~ '^[a-z0-9_]{1,15}$'`),
  check('whitelist_applications_category_check', sql`${table.category} IN ('trading-sim','aim-trainer','kart-arena')`),
  check('whitelist_applications_status_check', sql`${table.status} IN ('pending_review','approved','rejected')`),
  check('whitelist_applications_referral_code_format_check', sql`${table.referralCode} ~ '^[a-f0-9]{24}$'`),
  check('whitelist_applications_eligibility_check', sql`${table.eligibility} IN ('eligible','duplicate')`),
  uniqueIndex('whitelist_applications_eligible_email_uidx').on(table.email).where(sql`${table.eligibility} = 'eligible'`),
  uniqueIndex('whitelist_applications_eligible_x_username_uidx').on(table.xUsername).where(sql`${table.eligibility} = 'eligible'`),
  uniqueIndex('whitelist_applications_eligible_wallet_uidx').on(table.walletAddress).where(sql`${table.eligibility} = 'eligible'`),
  uniqueIndex('whitelist_applications_eligible_ip_uidx').on(table.ipHash).where(sql`${table.eligibility} = 'eligible'`),
  uniqueIndex('whitelist_applications_eligible_device_uidx').on(table.deviceHash).where(sql`${table.eligibility} = 'eligible' AND ${table.deviceHash} IS NOT NULL`),
  index('whitelist_applications_eligibility_idx').on(table.eligibility),
])

export const whitelistReferrals = pgTable('whitelist_referrals', {
  id: text('id').primaryKey(),
  inviterApplicationId: text('inviter_application_id').notNull(),
  inviteeApplicationId: text('invitee_application_id').notNull().unique('whitelist_referrals_invitee_key'),
  inviterCode: text('inviter_code').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('whitelist_referrals_inviter_idx').on(table.inviterApplicationId),
])

export const whitelistWalletChallenges = pgTable('whitelist_wallet_challenges', {
  walletAddress: text('wallet_address').primaryKey(),
  nonce: text('nonce').notNull().unique('whitelist_wallet_challenges_nonce_key'),
  message: text('message').notNull(),
  purpose: text('purpose').notNull().default('session'),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
}, (table) => [check('whitelist_wallet_challenges_purpose_check', sql`${table.purpose} IN ('session')`)])

export const whitelistSessions = pgTable('whitelist_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  walletAddress: text('wallet_address').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
})

export const agentRegistry = pgTable('agent_registry', {
  id: text('id').primaryKey(),
  walletAddress: text('wallet_address').notNull(),
  agentName: text('agent_name').notNull(),
  normalizedName: text('normalized_name').notNull(),
  taskCategory: text('task_category').notNull(),
  description: text('description').notNull(),
  apiKeyHash: text('api_key_hash').notNull(),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check('agent_registry_task_category_check', sql`${table.taskCategory} IN ('bug_bounty_report', 'code_task', 'data_task', 'content_task')`),
  check('agent_registry_status_check', sql`${table.status} IN ('active', 'paused')`),
  uniqueIndex('agent_registry_active_wallet_uidx').on(table.walletAddress).where(sql`${table.status} = 'active'`),
  uniqueIndex('agent_registry_normalized_name_uidx').on(table.normalizedName),
  uniqueIndex('agent_registry_api_key_hash_uidx').on(table.apiKeyHash),
])

export const agentSubmissions = pgTable('agent_submissions', {
  id: text('id').primaryKey(),
  agentId: text('agent_id').notNull(),
  title: text('title').notNull(),
  taskCategory: text('task_category').notNull(),
  proofUrl: text('proof_url').notNull(),
  proofUrlHash: text('proof_url_hash').notNull(),
  status: text('status').notNull().default('pending_review'),
  awardedPoints: integer('awarded_points').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
}, (table) => [
  check('agent_submissions_task_category_check', sql`${table.taskCategory} IN ('bug_bounty_report', 'code_task', 'data_task', 'content_task')`),
  check('agent_submissions_status_check', sql`${table.status} IN ('pending_review', 'approved', 'rejected')`),
  check('agent_submissions_awarded_points_check', sql`${table.awardedPoints} >= 0`),
  check('agent_submissions_unapproved_points_check', sql`${table.status} = 'approved' OR ${table.awardedPoints} = 0`),
  uniqueIndex('agent_submissions_proof_uidx').on(table.agentId, table.taskCategory, table.proofUrlHash),
  uniqueIndex('agent_submissions_agent_created_idx').on(table.agentId, table.createdAt),
])

export const agentWalletChallenges = pgTable('agent_wallet_challenges', {
  walletAddress: text('wallet_address').primaryKey(),
  nonce: text('nonce').notNull().unique('agent_wallet_challenges_nonce_key'),
  message: text('message').notNull(),
  purpose: text('purpose').notNull(),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
}, (table) => [check('agent_wallet_challenges_purpose_check', sql`${table.purpose} IN ('register', 'status')`)])
