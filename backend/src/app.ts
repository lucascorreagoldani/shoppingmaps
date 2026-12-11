import Fastify, { type FastifyInstance } from "fastify";
import compress from "@fastify/compress";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import type { EnvConfig } from "./config/EnvConfig.js";
import { AppError, InternalError } from "./domain/errors/AppError.js";
import type {
  ICacheService,
  IDatabaseClient,
  IMallRepository,
} from "./domain/interfaces/index.js";
import { RedisCacheService } from "./infrastructure/cache/RedisCacheService.js";
import { DatabaseInitializer } from "./infrastructure/database/DatabaseInitializer.js";
import { PostgresDatabase } from "./infrastructure/database/PostgresDatabase.js";
import { HealthController } from "./presentation/http/controllers/HealthController.js";
import { MallController } from "./presentation/http/controllers/MallController.js";
import { MallRepository } from "./repositories/MallRepository.js";
import { MallService } from "./services/MallService.js";

export interface AppBuilderDependencies {
  env: EnvConfig;
  database?: IDatabaseClient;
  cache?: ICacheService;
  mallRepo?: IMallRepository;
}

export interface BuiltApp {
  app: FastifyInstance;
  database: IDatabaseClient;
  cache: ICacheService;
  initializeDatabase: () => Promise<number>;
}

/**
 * Dependency-injected Fastify builder for ShoppingMaps API.
 */
export class FastifyAppBuilder {
  private readonly deps: AppBuilderDependencies;

  constructor(deps: AppBuilderDependencies) {
    this.deps = deps;
  }

  public async build(): Promise<BuiltApp> {
    const { env } = this.deps;
    const database =
      this.deps.database ?? new PostgresDatabase(env.values.DATABASE_URL);
    const cache =
      this.deps.cache ?? new RedisCacheService(env.values.REDIS_URL);

    const app = Fastify({
      logger: env.values.NODE_ENV !== "test",
      trustProxy: true,
    });

    await app.register(compress, { global: true });
    await app.register(helmet, { contentSecurityPolicy: false });
    await app.register(cors, { origin: env.corsOrigin });
    await app.register(rateLimit, {
      max: 120,
      timeWindow: "1 minute",
    });

    if (env.values.ENABLE_SWAGGER) {
      await app.register(swagger, {
        openapi: {
          info: {
            title: "ShoppingMaps API",
            description:
              "API REST para mapas indoor, pisos e lojas do ShoppingMaps",
            version: "1.0.0",
          },
        },
      });
      await app.register(swaggerUi, {
        routePrefix: "/docs",
      });
    }

    app.setErrorHandler((error, request, reply) => {
      reply.header("Content-Type", "application/problem+json");
      if (error instanceof AppError) {
        return reply
          .status(error.statusCode)
          .send(error.toProblemDetails(request.url));
      }
      request.log.error(error);
      const internal = new InternalError();
      return reply
        .status(internal.statusCode)
        .send(internal.toProblemDetails(request.url));
    });

    const mallRepo = this.deps.mallRepo ?? new MallRepository(database);
    const mallService = new MallService({
      repo: mallRepo,
      cache,
      ttlSeconds: env.values.CACHE_TTL_SECONDS,
    });

    const healthController = new HealthController(database, cache);
    const mallController = new MallController(mallService);

    app.get("/", async () => ({
      service: "shoppingmaps-api",
      name: "ShoppingMaps API",
      status: "ok",
      version: "1.0.0",
      endpoints: {
        health: "/health",
        malls: "/v1/malls",
        mallBySlug: "/v1/malls/:slug",
        mallVersion: "/v1/malls/:slug/version",
        mallStores: "/v1/malls/:slug/stores",
      },
    }));

    app.get("/health", healthController.check);

    for (const prefix of ["/v1", ""]) {
      app.get(`${prefix}/malls`, mallController.listMalls);
      app.get(`${prefix}/malls/:slug`, mallController.getMallBySlug);
      app.get(`${prefix}/malls/:slug/version`, mallController.getMallVersion);
      app.get(`${prefix}/malls/:slug/stores`, mallController.searchStores);
    }

    const initializeDatabase = async (): Promise<number> => {
      const initializer = new DatabaseInitializer(
        database,
        env.values.CONFIGS_DIR
      );
      const count = await initializer.initialize();
      await cache.deleteByPrefix("shoppingmaps:");
      return count;
    };

    return {
      app,
      database,
      cache,
      initializeDatabase,
    };
  }
}
