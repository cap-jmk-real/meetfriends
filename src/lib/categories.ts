export type VenueCategory = {
  id: string;
  label: string;
  /** Overpass tag filters, OR-combined within the category. */
  overpassFilters: string[];
};

export const VENUE_CATEGORIES: VenueCategory[] = [
  {
    id: "cafe",
    label: "Cafés",
    overpassFilters: ['nwr["amenity"="cafe"]["name"]'],
  },
  {
    id: "park",
    label: "Parks",
    // Skip relations — large park polygons time out public Overpass mirrors.
    overpassFilters: [
      'node["leisure"="park"]["name"]',
      'way["leisure"="park"]["name"]',
    ],
  },
  {
    id: "bar",
    label: "Bars",
    overpassFilters: ['nwr["amenity"~"bar|pub"]["name"]'],
  },
  {
    id: "restaurant",
    label: "Restaurants",
    overpassFilters: ['nwr["amenity"="restaurant"]["name"]'],
  },
  {
    id: "cultural",
    label: "Cultural",
    overpassFilters: [
      'nwr["tourism"~"museum|gallery|attraction"]["name"]',
      'nwr["place"="square"]["name"]',
    ],
  },
];

export function categoryById(id: string): VenueCategory | undefined {
  return VENUE_CATEGORIES.find((c) => c.id === id);
}

export function categoryIds(): string[] {
  return VENUE_CATEGORIES.map((c) => c.id);
}
