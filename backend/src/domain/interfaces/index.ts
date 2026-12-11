import type { PoolClient, QueryResult, QueryResultRow } from "pg";
import type {
  MallConfigDto,
  MallSummaryDto,
  StoreSearchFilter,
  StoreWithFloorDto,
} from "../models/MallModels.js";

export interface IDatabaseClient {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
  withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T>;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}

export interface ICacheService {
  getJson<T>(key: string): Promise<T | null>;
  setJson(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  deleteByPrefix(prefix: string): Promise<void>;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}

export interface IMallRepository {
  listMallSummaries(): Promise<MallSummaryDto[]>;
  findMallConfigBySlug(slug: string): Promise<MallConfigDto | null>;
  findMallVersionBySlug(slug: string): Promise<number | null>;
  searchStoresByMallSlug(
    slug: string,
    filter: StoreSearchFilter
  ): Promise<StoreWithFloorDto[] | null>;
}

export interface IMallService {
  listAvailableMalls(): Promise<MallSummaryDto[]>;
  getMallConfig(slug: string): Promise<MallConfigDto>;
  getMallVersion(slug: string): Promise<number>;
  searchStores(
    slug: string,
    filter: StoreSearchFilter
  ): Promise<StoreWithFloorDto[]>;
}
