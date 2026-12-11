import type {
  IDatabaseClient,
  IMallRepository,
} from "../domain/interfaces/index.js";
import type {
  CanvasDto,
  FloorLevelDto,
  MallConfigDto,
  MallSummaryDto,
  StoreDto,
  StoreSearchFilter,
  StoreWithFloorDto,
} from "../domain/models/MallModels.js";

interface MallRow {
  id: number;
  slug: string;
  display_name: string;
  country: string;
  country_code: string;
  state: string;
  state_code: string;
  city: string;
  address: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  canvas: CanvasDto;
  schema_version: string;
  version: number;
  last_updated: string;
  search_keywords: string[];
}

interface MallSummaryRow {
  id: number;
  slug: string;
  display_name: string;
  city: string;
  state_code: string;
  version: number;
  total_floors: string;
  total_stores: string;
}

interface FloorRow {
  id: string;
  level_order: number;
  short_code: string;
  display_name: string;
  subtitle: string;
}

interface StoreRow {
  id: string;
  floor_id: string;
  store_number: string;
  display_name: string;
  category: string;
  is_anchor: boolean;
  map_x: number;
  map_y: number;
  width: number;
  height: number;
  opening_hours: string;
  phone: string;
  tags: string[];
}

interface StoreWithFloorRow extends StoreRow {
  floor_short_code: string;
  floor_display_name: string;
  level_order: number;
}

/**
 * PostgreSQL repository for malls, floor plans, and indoor store catalogs.
 */
export class MallRepository implements IMallRepository {
  private readonly database: IDatabaseClient;

  constructor(database: IDatabaseClient) {
    this.database = database;
  }

  public async listMallSummaries(): Promise<MallSummaryDto[]> {
    const result = await this.database.query<MallSummaryRow>(
      `SELECT
        m.id,
        m.slug,
        m.display_name,
        m.city,
        m.state_code,
        m.version,
        COUNT(DISTINCT f.id)::text AS total_floors,
        COUNT(DISTINCT s.id)::text AS total_stores
      FROM malls m
      LEFT JOIN mall_floors f ON f.mall_id = m.id
      LEFT JOIN mall_stores s ON s.mall_id = m.id
      GROUP BY m.id
      ORDER BY m.id ASC`
    );

    return result.rows.map((row) => ({
      id: Number(row.id),
      slug: row.slug,
      displayName: row.display_name,
      city: row.city,
      stateCode: row.state_code,
      schemaVersion: Number(row.version) || 1,
      totalFloors: Number(row.total_floors) || 0,
      totalStores: Number(row.total_stores) || 0,
    }));
  }

  public async findMallConfigBySlug(
    slug: string
  ): Promise<MallConfigDto | null> {
    const mallRes = await this.database.query<MallRow>(
      `SELECT
        id, slug, display_name, country, country_code, state, state_code, city,
        address, postal_code, latitude, longitude, canvas, schema_version,
        version, last_updated, search_keywords
      FROM malls
      WHERE LOWER(slug) = LOWER($1)
      LIMIT 1`,
      [slug.trim()]
    );

    const mall = mallRes.rows[0];
    if (!mall) return null;

    const [floorsRes, storesRes] = await Promise.all([
      this.database.query<FloorRow>(
        `SELECT id, level_order, short_code, display_name, subtitle
         FROM mall_floors
         WHERE mall_id = $1
         ORDER BY level_order ASC`,
        [mall.id]
      ),
      this.database.query<StoreRow>(
        `SELECT
          id, floor_id, store_number, display_name, category, is_anchor,
          map_x, map_y, width, height, opening_hours, phone, tags
         FROM mall_stores
         WHERE mall_id = $1
         ORDER BY store_number ASC, display_name ASC`,
        [mall.id]
      ),
    ]);

    const storesByFloor = new Map<string, StoreDto[]>();
    for (const s of storesRes.rows) {
      const list = storesByFloor.get(s.floor_id) ?? [];
      list.push({
        id: s.id,
        storeNumber: s.store_number,
        displayName: s.display_name,
        category: s.category,
        isAnchor: Boolean(s.is_anchor),
        mapX: Number(s.map_x),
        mapY: Number(s.map_y),
        width: Number(s.width),
        height: Number(s.height),
        openingHours: s.opening_hours,
        phone: s.phone,
        tags: Array.isArray(s.tags) ? s.tags : [],
      });
      storesByFloor.set(s.floor_id, list);
    }

    const floors: FloorLevelDto[] = floorsRes.rows.map((f) => ({
      id: f.id,
      levelOrder: Number(f.level_order),
      shortCode: f.short_code,
      displayName: f.display_name,
      subtitle: f.subtitle,
      stores: storesByFloor.get(f.id) ?? [],
    }));

    return {
      id: Number(mall.id),
      slug: mall.slug,
      displayName: mall.display_name,
      country: mall.country,
      countryCode: mall.country_code,
      state: mall.state,
      stateCode: mall.state_code,
      city: mall.city,
      address: mall.address,
      postalCode: mall.postal_code,
      coordinates: {
        latitude: Number(mall.latitude),
        longitude: Number(mall.longitude),
      },
      canvas: mall.canvas,
      schemaVersion: mall.schema_version,
      lastUpdated: mall.last_updated,
      searchKeywords: Array.isArray(mall.search_keywords)
        ? mall.search_keywords
        : [],
      floors,
    };
  }

  public async findMallVersionBySlug(slug: string): Promise<number | null> {
    const res = await this.database.query<{ version: number }>(
      `SELECT version FROM malls WHERE LOWER(slug) = LOWER($1) LIMIT 1`,
      [slug.trim()]
    );
    const row = res.rows[0];
    return row ? Number(row.version) || 1 : null;
  }

  public async searchStoresByMallSlug(
    slug: string,
    filter: StoreSearchFilter
  ): Promise<StoreWithFloorDto[] | null> {
    const mallRes = await this.database.query<{ id: number }>(
      `SELECT id FROM malls WHERE LOWER(slug) = LOWER($1) LIMIT 1`,
      [slug.trim()]
    );
    const mall = mallRes.rows[0];
    if (!mall) return null;

    const params: unknown[] = [mall.id];
    const conditions: string[] = ["s.mall_id = $1"];

    if (filter.category && filter.category.trim()) {
      params.push(filter.category.trim().toLowerCase());
      conditions.push(`LOWER(s.category) = $${params.length}`);
    }

    if (filter.floor && filter.floor.trim()) {
      params.push(filter.floor.trim().toLowerCase());
      conditions.push(`LOWER(f.short_code) = $${params.length}`);
    }

    if (filter.q && filter.q.trim()) {
      params.push(`%${filter.q.trim()}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(s.display_name ILIKE ${p} OR s.store_number ILIKE ${p} OR s.tags::text ILIKE ${p})`
      );
    }

    const storesRes = await this.database.query<StoreWithFloorRow>(
      `SELECT
        s.id, s.floor_id, s.store_number, s.display_name, s.category, s.is_anchor,
        s.map_x, s.map_y, s.width, s.height, s.opening_hours, s.phone, s.tags,
        f.short_code AS floor_short_code,
        f.display_name AS floor_display_name,
        f.level_order
      FROM mall_stores s
      INNER JOIN mall_floors f ON f.id = s.floor_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY f.level_order ASC, s.store_number ASC, s.display_name ASC`,
      params
    );

    return storesRes.rows.map((s) => ({
      id: s.id,
      storeNumber: s.store_number,
      displayName: s.display_name,
      category: s.category,
      isAnchor: Boolean(s.is_anchor),
      mapX: Number(s.map_x),
      mapY: Number(s.map_y),
      width: Number(s.width),
      height: Number(s.height),
      openingHours: s.opening_hours,
      phone: s.phone,
      tags: Array.isArray(s.tags) ? s.tags : [],
      floorShortCode: s.floor_short_code,
      floorDisplayName: s.floor_display_name,
      levelOrder: Number(s.level_order),
    }));
  }
}
