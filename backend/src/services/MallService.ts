import { NotFoundError } from "../domain/errors/AppError.js";
import type {
  ICacheService,
  IMallRepository,
  IMallService,
} from "../domain/interfaces/index.js";
import type {
  MallConfigDto,
  MallSummaryDto,
  StoreSearchFilter,
  StoreWithFloorDto,
} from "../domain/models/MallModels.js";

/**
 * Cache-aside service layer exposing ShoppingMaps mall catalogs and store search.
 */
export class MallService implements IMallService {
  private readonly repo: IMallRepository;
  private readonly cache: ICacheService;
  private readonly ttlSeconds: number;

  constructor(options: {
    repo: IMallRepository;
    cache: ICacheService;
    ttlSeconds?: number;
  }) {
    this.repo = options.repo;
    this.cache = options.cache;
    this.ttlSeconds = options.ttlSeconds ?? 300;
  }

  public async listAvailableMalls(): Promise<MallSummaryDto[]> {
    const key = "shoppingmaps:malls:list";
    const cached = await this.cache.getJson<MallSummaryDto[]>(key);
    if (cached) return cached;

    const list = await this.repo.listMallSummaries();
    await this.cache.setJson(key, list, this.ttlSeconds);
    return list;
  }

  public async getMallConfig(slug: string): Promise<MallConfigDto> {
    const cleanSlug = slug.trim().toLowerCase();
    const key = `shoppingmaps:mall:${cleanSlug}:config`;
    const cached = await this.cache.getJson<MallConfigDto>(key);
    if (cached) return cached;

    const config = await this.repo.findMallConfigBySlug(cleanSlug);
    if (!config) {
      throw new NotFoundError(`Shopping '${slug}' não encontrado.`);
    }

    await this.cache.setJson(key, config, this.ttlSeconds);
    return config;
  }

  public async getMallVersion(slug: string): Promise<number> {
    const cleanSlug = slug.trim().toLowerCase();
    const key = `shoppingmaps:mall:${cleanSlug}:version`;
    const cached = await this.cache.getJson<{ version: number }>(key);
    if (cached) return cached.version;

    const version = await this.repo.findMallVersionBySlug(cleanSlug);
    if (version === null) {
      throw new NotFoundError(`Shopping '${slug}' não encontrado.`);
    }

    await this.cache.setJson(key, { version }, this.ttlSeconds);
    return version;
  }

  public async searchStores(
    slug: string,
    filter: StoreSearchFilter
  ): Promise<StoreWithFloorDto[]> {
    const stores = await this.repo.searchStoresByMallSlug(slug, filter);
    if (stores === null) {
      throw new NotFoundError(`Shopping '${slug}' não encontrado.`);
    }
    return stores;
  }
}
