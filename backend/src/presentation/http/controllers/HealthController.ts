import type { FastifyReply, FastifyRequest } from "fastify";
import type { ICacheService, IDatabaseClient } from "../../../domain/interfaces/index.js";

/**
 * Health check controller reporting PostgreSQL & Redis availability.
 */
export class HealthController {
  private readonly database: IDatabaseClient;
  private readonly cache: ICacheService;

  constructor(database: IDatabaseClient, cache: ICacheService) {
    this.database = database;
    this.cache = cache;
  }

  public check = async (
    _request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const [dbOk, redisOk] = await Promise.all([
      this.database.ping(),
      this.cache.ping(),
    ]);

    return reply.status(200).send({
      status: dbOk && redisOk ? "ok" : "degraded",
      service: "shoppingmaps-api",
      timestamp: Date.now(),
      services: {
        postgres: dbOk ? "healthy" : "unreachable",
        redis: redisOk ? "healthy" : "unreachable",
      },
    });
  };
}
