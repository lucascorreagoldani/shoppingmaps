export interface CoordinatesDto {
  latitude: number;
  longitude: number;
}

export interface CanvasDto {
  width: number;
  height: number;
  corridorWidth?: number;
  initialZoom?: number;
  minZoom?: number;
  maxZoom?: number;
}

export interface StoreDto {
  id: string;
  storeNumber: string;
  displayName: string;
  category: string;
  isAnchor: boolean;
  mapX: number;
  mapY: number;
  width: number;
  height: number;
  openingHours: string;
  phone: string;
  tags: string[];
}

export interface FloorLevelDto {
  id: string;
  levelOrder: number;
  shortCode: string;
  displayName: string;
  subtitle: string;
  stores: StoreDto[];
}

export interface MallConfigDto {
  id: number;
  slug: string;
  displayName: string;
  country: string;
  countryCode: string;
  state: string;
  stateCode: string;
  city: string;
  address: string;
  postalCode: string;
  coordinates: CoordinatesDto;
  canvas: CanvasDto;
  schemaVersion: string;
  lastUpdated: string;
  searchKeywords: string[];
  floors: FloorLevelDto[];
}

export interface MallSummaryDto {
  id: number;
  slug: string;
  displayName: string;
  city: string;
  stateCode: string;
  schemaVersion: number;
  totalFloors: number;
  totalStores: number;
}

export interface StoreSearchFilter {
  q?: string;
  category?: string;
  floor?: string;
}

export interface StoreWithFloorDto extends StoreDto {
  floorShortCode: string;
  floorDisplayName: string;
  levelOrder: number;
}
