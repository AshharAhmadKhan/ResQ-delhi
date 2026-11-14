CREATE TABLE hospitals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  short_name TEXT,
  category TEXT NOT NULL CHECK (category IN ('delhi_govt','mcd_ndmc','central_govt','society_autonomous')),
  specialty_type TEXT NOT NULL DEFAULT 'general' CHECK (specialty_type IN
    ('general','ayush','homeopathy','eye','maternity_child','cancer','mental_health','dental','liver','super_speciality','other')),
  address TEXT,
  pincode TEXT,
  phone TEXT,
  website TEXT,
  latitude REAL CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  longitude REAL CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  info_source_url TEXT,
  info_verified_on TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX idx_hospitals_category ON hospitals(category, is_active);

CREATE TABLE departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

-- OPD registration/clinic timings. One row per day. department_id NULL = hospital-wide registration.
CREATE TABLE opd_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id),
  department_id INTEGER REFERENCES departments(id),
  clinic_type TEXT NOT NULL DEFAULT 'morning' CHECK (clinic_type IN ('morning','special')),
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),  -- 1=Mon ... 7=Sun
  registration_start TEXT NOT NULL,   -- 'HH:MM' 24h
  registration_end TEXT NOT NULL,
  notes TEXT,
  source_url TEXT NOT NULL,
  verified_on TEXT NOT NULL,          -- 'YYYY-MM-DD'
  UNIQUE (hospital_id, department_id, clinic_type, day_of_week, registration_start)
);
CREATE INDEX idx_opd_hospital ON opd_schedules(hospital_id, day_of_week);

-- Reference capacity (historical/static). Either hospital-level or agency-level.
CREATE TABLE capacity_reference (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hospital_id INTEGER REFERENCES hospitals(id),
  agency_category TEXT,                -- used when the figure is agency-wide, not per hospital
  year_label TEXT NOT NULL,            -- e.g. '2021-22'
  sanctioned_beds INTEGER NOT NULL CHECK (sanctioned_beds >= 0),
  functional_beds INTEGER CHECK (functional_beds IS NULL OR functional_beds >= 0),
  source_url TEXT NOT NULL,
  note TEXT,
  CHECK (hospital_id IS NOT NULL OR agency_category IS NOT NULL)
);

-- Availability: ONE table; history = all rows; "current" = latest row per hospital+resource.
CREATE TABLE availability_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id),
  resource_type TEXT NOT NULL CHECK (resource_type IN ('general_bed','icu_bed','ventilator')),
  report_status TEXT NOT NULL DEFAULT 'reported' CHECK (report_status IN ('reported','unreported')),
  total INTEGER, occupied INTEGER, vacant INTEGER,
  verification TEXT NOT NULL DEFAULT 'unverified' CHECK (verification IN ('unverified','verified')),
  verified_at TEXT,
  source_type TEXT NOT NULL CHECK (source_type IN
    ('official_dashboard','hospital_report','hospital_website','phone_confirmation','demo')),
  source_url TEXT,
  reported_at TEXT NOT NULL,           -- as-of time stated by the source
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  note TEXT,
  CHECK (report_status = 'unreported'
         OR (total IS NOT NULL AND occupied IS NOT NULL AND vacant IS NOT NULL
             AND total >= 0 AND occupied >= 0 AND occupied <= total AND vacant = total - occupied))
);
CREATE INDEX idx_avail_lookup ON availability_records(hospital_id, resource_type, reported_at DESC, id DESC);

CREATE VIEW current_availability AS
SELECT a.* FROM availability_records a
WHERE a.id = (
  SELECT b.id FROM availability_records b
  WHERE b.hospital_id = a.hospital_id AND b.resource_type = a.resource_type
  ORDER BY b.reported_at DESC, b.id DESC LIMIT 1
);

-- Simulated queue (prototype). No personal data is stored.
CREATE TABLE queue_config (
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id),
  department_id INTEGER NOT NULL REFERENCES departments(id),
  avg_consult_minutes INTEGER NOT NULL CHECK (avg_consult_minutes > 0),
  active_doctors INTEGER NOT NULL CHECK (active_doctors >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (hospital_id, department_id)
);

CREATE TABLE tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id),
  department_id INTEGER NOT NULL REFERENCES departments(id),
  queue_date TEXT NOT NULL,            -- 'YYYY-MM-DD' in IST
  token_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','serving','completed','cancelled','no_show')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (hospital_id, department_id, queue_date, token_number)
);
CREATE INDEX idx_tokens_queue ON tokens(hospital_id, department_id, queue_date, status, token_number);
