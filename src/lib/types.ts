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

export type SharedPerson = {
  id?: string;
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
  address?: string;
};

export type HoursStatus = "open" | "closed" | "unknown";

export type Cluster = {
  id: string;
  centroid: LatLng;
  count: number;
  name: string;
};

export type TravelMode = "walk" | "transit";

export type JourneyTimeOptions = {
  departureTime?: Date;
  arrivalTime?: Date;
};

export type RouteSegment = {
  mode: TravelMode;
  line?: string;
  durationSeconds: number;
  distanceMeters: number;
  departure?: string;
  arrival?: string;
};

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
  clusterId?: string;
  address?: string;
};

export type SearchInput = {
  people: PersonInput[];
  categoryIds: string[];
  meetAt?: string;
  ignoreHours?: boolean;
  clusterId?: string;
  more?: number;
};

export type SearchResult = {
  places: RankedPlace[];
  clusters: Cluster[];
  meta: {
    candidateCount: number;
    filteredClosed: number;
    meetAtApplied: boolean;
    canLoadMore: boolean;
  };
};

export type RouteLeg = {
  personId: string;
  durationSeconds: number;
  distanceMeters: number;
  geometry: GeoJSON.LineString;
  summary: string;
  segments: RouteSegment[];
  walkingSeconds: number;
  transitSeconds: number;
  walkOnlySeconds: number;
  transitLeaveBy?: string;
  walkLeaveBy?: string;
};

export type ShareMeetupState = {
  people: SharedPerson[];
  categories: string[];
  meetAt: string;
};
