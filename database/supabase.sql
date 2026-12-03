BEGIN;

DO $$
BEGIN
  PERFORM pg_advisory_xact_lock(18426, 421);
END;
$$;
CREATE SCHEMA IF NOT EXISTS kadin;
REVOKE ALL ON SCHEMA kadin FROM PUBLIC;

CREATE TABLE IF NOT EXISTS kadin."user" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL,
  image TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin'))
);

CREATE TABLE IF NOT EXISTS kadin.session (
  id TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  token TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES kadin."user"(id) ON DELETE CASCADE
);

ALTER TABLE kadin."user" ADD COLUMN IF NOT EXISTS supabase_user_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS user_supabase_user_id_idx ON kadin."user" (supabase_user_id);
ALTER TABLE kadin.session ADD COLUMN IF NOT EXISTS supabase_admin_id TEXT;

CREATE TABLE IF NOT EXISTS kadin.account (
  id TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES kadin."user"(id) ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  scope TEXT,
  password TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS kadin.verification (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "session_userId_idx" ON kadin.session ("userId");
CREATE INDEX IF NOT EXISTS "account_userId_idx" ON kadin.account ("userId");
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON kadin.verification (identifier);

CREATE TABLE IF NOT EXISTS kadin.settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kadin.periods (
  id TEXT PRIMARY KEY,
  start_year INTEGER NOT NULL,
  end_year INTEGER NOT NULL CHECK (end_year >= start_year),
  UNIQUE (start_year, end_year)
);

CREATE TABLE IF NOT EXISTS kadin.officials (
  id TEXT PRIMARY KEY,
  period_id TEXT NOT NULL REFERENCES kadin.periods(id),
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  division TEXT NOT NULL,
  instagram TEXT,
  UNIQUE (period_id, name, title)
);

CREATE TABLE IF NOT EXISTS kadin.articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  media_url TEXT,
  featured_style TEXT NOT NULL DEFAULT 'fasad',
  published_at TEXT
);

CREATE TABLE IF NOT EXISTS kadin.article_covers (
  article_id TEXT PRIMARY KEY REFERENCES kadin.articles(id) ON DELETE CASCADE,
  url TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kadin.article_cover_uploads (
  article_id TEXT PRIMARY KEY REFERENCES kadin.articles(id) ON DELETE CASCADE,
  image BYTEA NOT NULL CHECK (octet_length(image) BETWEEN 1 AND 1000000)
);

CREATE TABLE IF NOT EXISTS kadin.applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES kadin."user"(id),
  type TEXT NOT NULL CHECK (type IN ('UMKM', 'Perusahaan', 'Asosiasi', 'Lainnya')),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  consent_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Diterima' CHECK (status IN ('Diterima', 'Perlu Perbaikan', 'Pemeriksaan Selesai')),
  review_note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

ALTER TABLE kadin.applications ADD COLUMN IF NOT EXISTS decision TEXT CHECK (decision IN ('Disetujui', 'Ditolak'));

CREATE TABLE IF NOT EXISTS kadin.application_tactlink_qrs (
  application_id TEXT PRIMARY KEY REFERENCES kadin.applications(id) ON DELETE CASCADE,
  image BYTEA NOT NULL CHECK (octet_length(image) BETWEEN 1 AND 2097152)
);

ALTER TABLE kadin."user" ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.session ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.account ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.verification ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.officials ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.article_covers ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.article_cover_uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE kadin.application_tactlink_qrs ENABLE ROW LEVEL SECURITY;

COMMIT;

SELECT tablename AS tabel_kadin
FROM pg_catalog.pg_tables
WHERE schemaname = 'kadin'
ORDER BY tablename;
