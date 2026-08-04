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
    overpassFilters: ['node["amenity"="cafe"]', 'way["amenity"="cafe"]'],
  },
  {
    id: "park",
    label: "Parks",
    overpassFilters: [
      'node["leisure"="park"]',
      'way["leisure"="park"]',
      'relation["leisure"="park"]',
    ],
  },
  {
    id: "bar",
    label: "Bars",
    overpassFilters: [
      'node["amenity"="bar"]',
      'way["amenity"="bar"]',
      'node["amenity"="pub"]',
      'way["amenity"="pub"]',
    ],
  },
  {
    id: "restaurant",
    label: "Restaurants",
    overpassFilters: [
      'node["amenity"="restaurant"]',
      'way["amenity"="restaurant"]',
    ],
  },
  {
    id: "cultural",
    label: "Cultural",
    overpassFilters: [
      'node["tourism"="museum"]',
      'way["tourism"="museum"]',
      'node["tourism"="gallery"]',
      'way["tourism"="gallery"]',
      'node["tourism"="attraction"]',
      'way["tourism"="attraction"]',
      'node["place"="square"]',
      'way["place"="square"]',
    ],
  },
];

export function categoryById(id: string): VenueCategory | undefined {
  return VENUE_CATEGORIES.find((c) => c.id === id);
}

export function categoryIds(): string[] {
  return VENUE_CATEGORIES.map((c) => c.id);
}
