import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FastifyAppBuilder } from "./app.js";
import { EnvConfig } from "./config/EnvConfig.js";
import type {
  ICacheService,
  IDatabaseClient,
  IMallRepository,
} from "./domain/interfaces/index.js";
import type { MallConfigDto } from "./domain/models/MallModels.js";

function loadFixtureMall(): MallConfigDto {
  const fixturePath = path.resolve(
    process.cwd(),
    "../shared/configs/brazil-santacatarina-florianopolis-villaromanashopping.json"
  );
  return JSON.parse(fs.readFileSync(fixturePath, "utf-8")) as MallConfigDto;
}

function createInMemoryDeps() {
  const mall = loadFixtureMall();
  const totalStores = mall.floors.reduce((acc, f) => acc + f.stores.length, 0);

  const database: IDatabaseClient = {
    query: async () => {
      throw new Error("not used in unit mock");
    },
    withTransaction: async () => {
      throw new Error("not used in unit mock");
    },
    ping: async () => true,
    close: async () => undefined,
  };

  const store = new Map<string, string>();
  const cache: ICacheService = {
    getJson: async <T>(key: string) => {
      const raw = store.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    },
    setJson: async (key: string, value: unknown) => {
      store.set(key, JSON.stringify(value));
    },
    deleteByPrefix: async (prefix: string) => {
      for (const k of store.keys()) {
        if (k.startsWith(prefix)) store.delete(k);
      }
    },
    ping: async () => true,
    close: async () => undefined,
  };

  const mallRepo: IMallRepository = {
    listMallSummaries: async () => [
      {
        id: mall.id,
        slug: mall.slug,
        displayName: mall.displayName,
        city: mall.city,
        stateCode: mall.stateCode,
        schemaVersion: 1,
        totalFloors: mall.floors.length,
        totalStores,
      },
    ],
    findMallConfigBySlug: async (slug: string) =>
      slug.toLowerCase() === mall.slug ? mall : null,
    findMallVersionBySlug: async (slug: string) =>
      slug.toLowerCase() === mall.slug ? 1 : null,
    searchStoresByMallSlug: async (slug, filter) => {
      if (slug.toLowerCase() !== mall.slug) return null;
      const items = mall.floors.flatMap((floor) =>
        floor.stores.map((s) => ({
          ...s,
          floorShortCode: floor.shortCode,
          floorDisplayName: floor.displayName,
          levelOrder: floor.levelOrder,
        }))
      );
      return items.filter((item) => {
        if (
          filter.category &&
          item.category.toLowerCase() !== filter.category.toLowerCase()
        ) {
          return false;
        }
        if (
          filter.floor &&
          item.floorShortCode.toLowerCase() !== filter.floor.toLowerCase()
        ) {
          return false;
        }
        if (filter.q) {
          const needle = filter.q.toLowerCase();
          return (
            item.displayName.toLowerCase().includes(needle) ||
            item.storeNumber.toLowerCase().includes(needle) ||
            item.tags.some((t) => t.toLowerCase().includes(needle))
          );
        }
        return true;
      });
    },
  };

  return { mall, totalStores, database, cache, mallRepo };
}

describe("ShoppingMaps API contract tests", () => {
  it("serves /health, /v1/malls, /v1/malls/:slug, version, store search, and RFC 9457 404", async () => {
    const { totalStores, database, cache, mallRepo } = createInMemoryDeps();
    const env = new EnvConfig({
      NODE_ENV: "test",
      AUTO_MIGRATE: "false",
      ENABLE_SWAGGER: "false",
    });

    const { app } = await new FastifyAppBuilder({
      env,
      database,
      cache,
      mallRepo,
    }).build();

    const rootRes = await app.inject({ method: "GET", url: "/" });
    expect(rootRes.statusCode).toBe(200);
    expect(rootRes.json()).toMatchObject({
      service: "shoppingmaps-api",
      status: "ok",
    });

    const healthRes = await app.inject({ method: "GET", url: "/health" });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json()).toMatchObject({
      status: "ok",
      service: "shoppingmaps-api",
      services: { postgres: "healthy", redis: "healthy" },
    });

    const listRes = await app.inject({ method: "GET", url: "/v1/malls" });
    expect(listRes.statusCode).toBe(200);
    const listBody = listRes.json() as Array<Record<string, unknown>>;
    expect(listBody).toHaveLength(1);
    expect(listBody[0]).toMatchObject({
      id: 1,
      slug: "villa-romana-florianopolis",
      schemaVersion: 1,
      totalFloors: 4,
      totalStores,
    });

    const detailRes = await app.inject({
      method: "GET",
      url: "/v1/malls/villa-romana-florianopolis",
    });
    expect(detailRes.statusCode).toBe(200);
    const detailBody = detailRes.json() as MallConfigDto;
    expect(detailBody.schemaVersion).toBe("1.1.0");
    expect(detailBody.floors).toHaveLength(4);

    const versionRes = await app.inject({
      method: "GET",
      url: "/v1/malls/villa-romana-florianopolis/version",
    });
    expect(versionRes.statusCode).toBe(200);
    expect(versionRes.json()).toEqual({ version: 1 });

    const searchRes = await app.inject({
      method: "GET",
      url: "/v1/malls/villa-romana-florianopolis/stores?q=carrefour",
    });
    expect(searchRes.statusCode).toBe(200);
    const searchBody = searchRes.json() as Array<{ displayName: string }>;
    expect(searchBody.length).toBeGreaterThanOrEqual(1);
    expect(searchBody[0]?.displayName).toContain("Carrefour");

    const missingRes = await app.inject({
      method: "GET",
      url: "/v1/malls/does-not-exist",
    });
    expect(missingRes.statusCode).toBe(404);
    expect(missingRes.headers["content-type"]).toContain(
      "application/problem+json"
    );

    await app.close();
  });
});
