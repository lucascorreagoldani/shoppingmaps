import "dotenv/config";
import path from "node:path";
import { z } from "zod";

const booleanFlag = (defaultValue: boolean) =>
  z.preprocess((val) => {
    if (val === undefined || val === null || val === "") return defaultValue;
    if (typeof val === "boolean") return val;
    const normalized = String(val).trim().toLowerCase();
    return normalized === "true" || normalized === "1" || normalized === "yes";
  }, z.boolean());

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://shoppingmaps:shoppingmaps_dev@127.0.0.1:5436/shoppingmaps_db"),
  REDIS_URL: z
    .string()
    .min(1)
    .default("redis://:shoppingmaps_redis_dev@127.0.0.1:6383"),
  CONFIGS_DIR: z
    .string()
    .default(path.resolve(process.cwd(), "../shared/configs")),
  AUTO_MIGRATE: booleanFlag(true),
  CORS_ORIGIN: z.string().default("*"),
  ENABLE_SWAGGER: booleanFlag(true),
  CACHE_TTL_SECONDS: z.coerce.number().int().min(10).max(86400).default(300),
});

export type EnvValues = z.infer<typeof EnvSchema>;

/**
 * Validated runtime environment configuration for ShoppingMaps API.
 */
export class EnvConfig {
  public readonly values: EnvValues;

  constructor(source: NodeJS.ProcessEnv = process.env) {
    const normalized: NodeJS.ProcessEnv = {
      ...source,
      AUTO_MIGRATE:
        source.AUTO_MIGRATE ?? (source.NODE_ENV === "test" ? "false" : "true"),
      ENABLE_SWAGGER:
        source.ENABLE_SWAGGER ??
        (source.NODE_ENV === "production" ? "false" : "true"),
    };
    this.values = EnvSchema.parse(normalized);
  }

  public get corsOrigin(): boolean | string[] {
    const raw = this.values.CORS_ORIGIN.trim();
    if (!raw || raw === "*") return true;
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
}
