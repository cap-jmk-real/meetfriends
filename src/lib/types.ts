export type LatLng = {
  lat: number;
  lng: number;
};

export type PersonInput = {
  id: string;
  name?: string;
  lat: number;
  lng: number;
};

export type GeocodeHit = {
  label: string;
  lat: number;
  lng: number;
};

export type Venue = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  categoryId: string;
  openingHours?: string;
};

export type HoursStatus = "open" | "closed" | "unknown";

export type RankedPlace = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  categoryId: string;
  timesSeconds: number[];
  maxSeconds: number;
  avgSeconds: number;
  hoursStatus?: HoursStatus;
};

export type SearchInput = {
  people: PersonInput[];
  categoryIds: string[];
  meetAt?: string;
  ignoreHours?: boolean;
};

export type SearchResult = {
  places: RankedPlace[];
  meta: {
    candidateCount: number;
    filteredClosed: number;
    meetAtApplied: boolean;
  };
};

export type RouteLeg = {
  personId: string;
  durationSeconds: number;
  distanceMeters: number;
  geometry: GeoJSON.LineString;
  summary: string;
};
