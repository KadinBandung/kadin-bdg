BEGIN;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS periods (
  id TEXT PRIMARY KEY,
  start_year INTEGER NOT NULL,
  end_year INTEGER NOT NULL CHECK (end_year >= start_year),
  UNIQUE (start_year, end_year)
);

CREATE TABLE IF NOT EXISTS officials (
  id TEXT PRIMARY KEY,
  period_id TEXT NOT NULL REFERENCES periods(id),
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  division TEXT NOT NULL,
  instagram TEXT,
  UNIQUE (period_id, name, title)
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  media_url TEXT,
  featured_style TEXT NOT NULL DEFAULT 'fasad',
  published_at TEXT
);

CREATE TABLE IF NOT EXISTS article_covers (
  article_id TEXT PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE,
  url TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS article_cover_uploads (
  article_id TEXT PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE,
  image BLOB NOT NULL CHECK (length(image) BETWEEN 1 AND 1000000)
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES "user"(id),
  type TEXT NOT NULL CHECK (type IN ('UMKM', 'Perusahaan', 'Asosiasi', 'Lainnya')),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  consent_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Diterima' CHECK (status IN ('Diterima', 'Perlu Perbaikan', 'Pemeriksaan Selesai')),
  decision TEXT CHECK (decision IN ('Disetujui', 'Ditolak')),
  review_note TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS application_tactlink_qrs (
  application_id TEXT PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
  image BLOB NOT NULL CHECK (length(image) BETWEEN 1 AND 2097152)
);

COMMIT;
