"use client";

import { useEffect, useRef } from "react";
import {
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  LngLatBounds,
  setWorkerUrl,
  type MapMouseEvent,
  type GeoJSONSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { PersonInput, RankedPlace, RouteLeg } from "@/lib/types";
import { PERSON_COLORS } from "@/lib/colors";

// Bundlers rewrite import.meta.url, so MapLibre's default worker path 404s as HTML.
setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

type Props = {
  people: PersonInput[];
  places: RankedPlace[];
  selectedPlaceId: string | null;
  routes: RouteLeg[];
  pinDropMode: boolean;
  selectedClusterId?: string | null;
  onMapClick: (lat: number, lng: number) => void;
};

export function MapView({
  people,
  places,
  selectedPlaceId,
  routes,
  pinDropMode,
  selectedClusterId,
  onMapClick,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const personMarkers = useRef<Marker[]>([]);
  const placeMarkers = useRef<Marker[]>([]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          carto: {
            type: "raster",
            tiles: [
              "https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png",
            ],
            tileSize: 256,
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; CARTO',
          },
        },
        layers: [{ id: "carto", type: "raster", source: "carto" }],
      },
      center: [13.405, 52.52],
      zoom: 11,
    });

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;

    // MapLibre sets position:relative on the container, so size comes from the
    // wrapper — resize when that wrapper changes (layout / mobile chrome).
    const resize = () => map.resize();
    map.once("load", resize);
    const ro = new ResizeObserver(resize);
    const wrap = containerRef.current.parentElement;
    if (wrap) ro.observe(wrap);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handler = (e: MapMouseEvent) => {
      if (!pinDropMode) return;
      onMapClick(e.lngLat.lat, e.lngLat.lng);
    };

    map.on("click", handler);
    map.getCanvas().style.cursor = pinDropMode ? "crosshair" : "";

    return () => {
      map.off("click", handler);
      if (mapRef.current) mapRef.current.getCanvas().style.cursor = "";
    };
  }, [pinDropMode, onMapClick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    personMarkers.current.forEach((m) => m.remove());
    personMarkers.current = people.map((person, i) => {
      const el = document.createElement("div");
      el.className = "mf-person-marker";
      el.style.background = PERSON_COLORS[i % PERSON_COLORS.length];
      el.title = person.name || `Person ${i + 1}`;
      return new Marker({ element: el })
        .setLngLat([person.lng, person.lat])
        .addTo(map);
    });
  }, [people]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    placeMarkers.current.forEach((m) => m.remove());
    placeMarkers.current = places.map((place) => {
      const el = document.createElement("div");
      el.className =
        place.id === selectedPlaceId
          ? "mf-place-marker mf-place-marker--selected"
          : "mf-place-marker";
      el.title = place.name;
      if (selectedClusterId) {
        const inCluster = (place.clusterId ?? null) === selectedClusterId;
        el.style.opacity = inCluster ? "1" : "0.35";
      }
      return new Marker({ element: el })
        .setLngLat([place.lng, place.lat])
        .addTo(map);
    });
  }, [places, selectedPlaceId, selectedClusterId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const sourceId = "meetup-routes";
    const layerId = "meetup-routes-line";

    const features: GeoJSON.Feature[] = routes.map((leg, i) => ({
      type: "Feature",
      properties: {
        color: PERSON_COLORS[i % PERSON_COLORS.length],
      },
      geometry: leg.geometry,
    }));

    const data: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features,
    };

    const apply = () => {
      if (map.getSource(sourceId)) {
        (map.getSource(sourceId) as GeoJSONSource).setData(data);
      } else {
        map.addSource(sourceId, { type: "geojson", data });
        map.addLayer({
          id: layerId,
          type: "line",
          source: sourceId,
          paint: {
            "line-color": ["get", "color"],
            "line-width": 4,
            "line-opacity": 0.85,
          },
        });
      }
    };

    if (map.isStyleLoaded()) apply();
    else map.once("load", apply);
  }, [routes]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const coords: [number, number][] = [
      ...people.map((p) => [p.lng, p.lat] as [number, number]),
      ...places.map((p) => [p.lng, p.lat] as [number, number]),
    ];
    if (coords.length === 0) return;

    if (coords.length === 1) {
      map.easeTo({ center: coords[0], zoom: 13 });
      return;
    }

    const bounds = coords.reduce(
      (b, c) => b.extend(c),
      new LngLatBounds(coords[0], coords[0]),
    );
    map.fitBounds(bounds, { padding: 64, maxZoom: 14, duration: 600 });
  }, [people, places]);

  // Outer absolute shell gives size; MapLibre forces position:relative on the
  // map root, which would cancel Tailwind `absolute inset-0` (height collapses to 0).
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
