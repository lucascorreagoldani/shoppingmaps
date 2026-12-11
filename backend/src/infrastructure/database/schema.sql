-- ShoppingMaps PostgreSQL Schema (Idempotent DDL)

CREATE TABLE IF NOT EXISTS malls (
    id INTEGER PRIMARY KEY,
    slug VARCHAR(120) NOT NULL UNIQUE,
    display_name VARCHAR(160) NOT NULL,
    country VARCHAR(80) NOT NULL,
    country_code VARCHAR(8) NOT NULL,
    state VARCHAR(80) NOT NULL,
    state_code VARCHAR(16) NOT NULL,
    city VARCHAR(120) NOT NULL,
    address VARCHAR(255) NOT NULL,
    postal_code VARCHAR(32) NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    canvas JSONB NOT NULL,
    schema_version VARCHAR(32) NOT NULL,
    version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
    last_updated VARCHAR(64) NOT NULL,
    search_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at BIGINT NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
);
CREATE INDEX IF NOT EXISTS idx_malls_slug ON malls(slug);

CREATE TABLE IF NOT EXISTS mall_floors (
    id UUID PRIMARY KEY,
    mall_id INTEGER NOT NULL REFERENCES malls(id) ON DELETE CASCADE,
    level_order INTEGER NOT NULL,
    short_code VARCHAR(16) NOT NULL,
    display_name VARCHAR(160) NOT NULL,
    subtitle VARCHAR(255) NOT NULL DEFAULT '',
    CONSTRAINT uq_mall_floors_mall_order UNIQUE (mall_id, level_order)
);
CREATE INDEX IF NOT EXISTS idx_mall_floors_mall_order ON mall_floors(mall_id, level_order);

CREATE TABLE IF NOT EXISTS mall_stores (
    id UUID PRIMARY KEY,
    mall_id INTEGER NOT NULL REFERENCES malls(id) ON DELETE CASCADE,
    floor_id UUID NOT NULL REFERENCES mall_floors(id) ON DELETE CASCADE,
    store_number VARCHAR(40) NOT NULL,
    display_name VARCHAR(160) NOT NULL,
    category VARCHAR(64) NOT NULL,
    is_anchor BOOLEAN NOT NULL DEFAULT false,
    map_x DOUBLE PRECISION NOT NULL,
    map_y DOUBLE PRECISION NOT NULL,
    width DOUBLE PRECISION NOT NULL,
    height DOUBLE PRECISION NOT NULL,
    opening_hours VARCHAR(120) NOT NULL DEFAULT '',
    phone VARCHAR(60) NOT NULL DEFAULT '',
    tags JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_mall_stores_mall_floor ON mall_stores(mall_id, floor_id);
CREATE INDEX IF NOT EXISTS idx_mall_stores_mall_category ON mall_stores(mall_id, category);
