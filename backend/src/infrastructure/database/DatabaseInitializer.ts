import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { IDatabaseClient } from "../../domain/interfaces/index.js";

const StoreSeedSchema = z.object({
  id: z.string().uuid(),
  storeNumber: z.string(),
  displayName: z.string(),
  category: z.string(),
  isAnchor: z.boolean().default(false),
  mapX: z.number(),
  mapY: z.number(),
  width: z.number(),
  height: z.number(),
  openingHours: z.string().default(""),
  phone: z.string().default(""),
  tags: z.array(z.string()).default([]),
});

const FloorSeedSchema = z.object({
  id: z.string().uuid(),
  levelOrder: z.number().int(),
  shortCode: z.string(),
  displayName: z.string(),
  subtitle: z.string().default(""),
  stores: z.array(StoreSeedSchema),
});

const MallSeedSchema = z.object({
  id: z.number().int().positive(),
  slug: z.string().min(1),
  displayName: z.string().min(1),
  country: z.string().min(1),
  countryCode: z.string().min(1),
  state: z.string().min(1),
  stateCode: z.string().min(1),
  city: z.string().min(1),
  address: z.string().min(1),
  postalCode: z.string().min(1),
  coordinates: z.object({
    latitude: z.number(),
    longitude: z.number(),
  }),
  canvas: z.object({
    width: z.number(),
    height: z.number(),
    corridorWidth: z.number().optional(),
    initialZoom: z.number().optional(),
    minZoom: z.number().optional(),
    maxZoom: z.number().optional(),
  }),
  schemaVersion: z.string().default("1.0.0"),
  version: z.number().int().positive().optional(),
  lastUpdated: z.string().default(() => new Date().toISOString()),
  searchKeywords: z.array(z.string()).default([]),
  floors: z.array(FloorSeedSchema),
});

function parseVersionNumber(schemaVersion: string, explicitVersion?: number): number {
  if (explicitVersion && explicitVersion > 0) return explicitVersion;
  const major = Number(schemaVersion.split(".")[0]);
  return Number.isInteger(major) && major > 0 ? major : 1;
}

/**
 * Applies idempotent DDL (`schema.sql`) and seeds all `{country}-{state}-{city}-{name}.json`
 * mall configuration files found under `CONFIGS_DIR` into PostgreSQL.
 */
export class DatabaseInitializer {
  private readonly database: IDatabaseClient;
  private readonly configsDir: string;

  constructor(database: IDatabaseClient, configsDir: string) {
    this.database = database;
    this.configsDir = configsDir;
  }

  public async initialize(): Promise<number> {
    const schemaSql = this.loadSchemaSql();
    await this.database.query(schemaSql);
    return this.seedMallConfigs();
  }

  private loadSchemaSql(): string {
    const candidates = [
      path.resolve(import.meta.dirname, "schema.sql"),
      path.resolve(process.cwd(), "dist/infrastructure/database/schema.sql"),
      path.resolve(process.cwd(), "src/infrastructure/database/schema.sql"),
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate, "utf-8");
      }
    }

    throw new Error("Could not locate schema.sql for ShoppingMaps database.");
  }

  private async seedMallConfigs(): Promise<number> {
    if (!fs.existsSync(this.configsDir)) {
      return 0;
    }

    const files = fs
      .readdirSync(this.configsDir)
      .filter((name) => name.toLowerCase().endsWith(".json"))
      .sort();

    let count = 0;

    for (const fileName of files) {
      const fullPath = path.join(this.configsDir, fileName);
      const raw = JSON.parse(fs.readFileSync(fullPath, "utf-8")) as unknown;
      const mall = MallSeedSchema.parse(raw);
      const versionInt = parseVersionNumber(mall.schemaVersion, mall.version);
      const now = Date.now();

      await this.database.withTransaction(async (client) => {
        await client.query(
          `INSERT INTO malls (
            id, slug, display_name, country, country_code, state, state_code, city,
            address, postal_code, latitude, longitude, canvas, schema_version,
            version, last_updated, search_keywords, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8,
            $9, $10, $11, $12, $13::jsonb, $14,
            $15, $16, $17::jsonb, $18
          )
          ON CONFLICT (id) DO UPDATE SET
            slug = EXCLUDED.slug,
            display_name = EXCLUDED.display_name,
            country = EXCLUDED.country,
            country_code = EXCLUDED.country_code,
            state = EXCLUDED.state,
            state_code = EXCLUDED.state_code,
            city = EXCLUDED.city,
            address = EXCLUDED.address,
            postal_code = EXCLUDED.postal_code,
            latitude = EXCLUDED.latitude,
            longitude = EXCLUDED.longitude,
            canvas = EXCLUDED.canvas,
            schema_version = EXCLUDED.schema_version,
            version = EXCLUDED.version,
            last_updated = EXCLUDED.last_updated,
            search_keywords = EXCLUDED.search_keywords,
            updated_at = EXCLUDED.updated_at`,
          [
            mall.id,
            mall.slug,
            mall.displayName,
            mall.country,
            mall.countryCode,
            mall.state,
            mall.stateCode,
            mall.city,
            mall.address,
            mall.postalCode,
            mall.coordinates.latitude,
            mall.coordinates.longitude,
            JSON.stringify(mall.canvas),
            mall.schemaVersion,
            versionInt,
            mall.lastUpdated,
            JSON.stringify(mall.searchKeywords),
            now,
          ]
        );

        const floorIds = mall.floors.map((f) => f.id);
        const storeIds = mall.floors.flatMap((f) => f.stores.map((s) => s.id));

        if (storeIds.length > 0) {
          await client.query(
            `DELETE FROM mall_stores WHERE mall_id = $1 AND NOT (id = ANY($2::uuid[]))`,
            [mall.id, storeIds]
          );
        } else {
          await client.query(`DELETE FROM mall_stores WHERE mall_id = $1`, [
            mall.id,
          ]);
        }

        if (floorIds.length > 0) {
          await client.query(
            `DELETE FROM mall_floors WHERE mall_id = $1 AND NOT (id = ANY($2::uuid[]))`,
            [mall.id, floorIds]
          );
        } else {
          await client.query(`DELETE FROM mall_floors WHERE mall_id = $1`, [
            mall.id,
          ]);
        }

        for (const floor of mall.floors) {
          await client.query(
            `INSERT INTO mall_floors (
              id, mall_id, level_order, short_code, display_name, subtitle
            ) VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (id) DO UPDATE SET
              mall_id = EXCLUDED.mall_id,
              level_order = EXCLUDED.level_order,
              short_code = EXCLUDED.short_code,
              display_name = EXCLUDED.display_name,
              subtitle = EXCLUDED.subtitle`,
            [
              floor.id,
              mall.id,
              floor.levelOrder,
              floor.shortCode,
              floor.displayName,
              floor.subtitle,
            ]
          );

          for (const store of floor.stores) {
            await client.query(
              `INSERT INTO mall_stores (
                id, mall_id, floor_id, store_number, display_name, category,
                is_anchor, map_x, map_y, width, height, opening_hours, phone, tags
              ) VALUES (
                $1, $2, $3, $4, $5, $6,
                $7, $8, $9, $10, $11, $12, $13, $14::jsonb
              )
              ON CONFLICT (id) DO UPDATE SET
                mall_id = EXCLUDED.mall_id,
                floor_id = EXCLUDED.floor_id,
                store_number = EXCLUDED.store_number,
                display_name = EXCLUDED.display_name,
                category = EXCLUDED.category,
                is_anchor = EXCLUDED.is_anchor,
                map_x = EXCLUDED.map_x,
                map_y = EXCLUDED.map_y,
                width = EXCLUDED.width,
                height = EXCLUDED.height,
                opening_hours = EXCLUDED.opening_hours,
                phone = EXCLUDED.phone,
                tags = EXCLUDED.tags`,
              [
                store.id,
                mall.id,
                floor.id,
                store.storeNumber,
                store.displayName,
                store.category,
                store.isAnchor,
                store.mapX,
                store.mapY,
                store.width,
                store.height,
                store.openingHours,
                store.phone,
                JSON.stringify(store.tags),
              ]
            );
          }
        }
      });

      count += 1;
    }

    return count;
  }
}
