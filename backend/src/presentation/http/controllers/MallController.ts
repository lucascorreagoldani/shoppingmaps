import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { ValidationError } from "../../../domain/errors/AppError.js";
import type { IMallService } from "../../../domain/interfaces/index.js";

const SlugParamsSchema = z.object({
  slug: z.string().trim().min(1).max(120),
});

const StoreSearchQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(64).optional(),
  floor: z.string().trim().max(16).optional(),
});

/**
 * HTTP controller serving ShoppingMaps mall summaries, full layouts, versions, and store search.
 */
export class MallController {
  private readonly mallService: IMallService;

  constructor(mallService: IMallService) {
    this.mallService = mallService;
  }

  public listMalls = async (
    _request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const malls = await this.mallService.listAvailableMalls();
    return reply.status(200).send(malls);
  };

  public getMallBySlug = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const parsed = SlugParamsSchema.safeParse(request.params);
    if (!parsed.success) {
      throw new ValidationError("Slug do shopping inválido.");
    }
    const mall = await this.mallService.getMallConfig(parsed.data.slug);
    return reply.status(200).send(mall);
  };

  public getMallVersion = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const parsed = SlugParamsSchema.safeParse(request.params);
    if (!parsed.success) {
      throw new ValidationError("Slug do shopping inválido.");
    }
    const version = await this.mallService.getMallVersion(parsed.data.slug);
    return reply.status(200).send({ version });
  };

  public searchStores = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<FastifyReply> => {
    const parsedParams = SlugParamsSchema.safeParse(request.params);
    if (!parsedParams.success) {
      throw new ValidationError("Slug do shopping inválido.");
    }
    const parsedQuery = StoreSearchQuerySchema.safeParse(request.query ?? {});
    if (!parsedQuery.success) {
      throw new ValidationError("Parâmetros de busca inválidos.");
    }
    const stores = await this.mallService.searchStores(
      parsedParams.data.slug,
      parsedQuery.data
    );
    return reply.status(200).send(stores);
  };
}
