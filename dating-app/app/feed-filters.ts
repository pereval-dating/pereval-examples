export const cities = {
  Moscow: { country: "RU", lat: 55.75, lon: 37.62 },
  London: { country: "GB", lat: 51.51, lon: -0.13 },
  "New York": { country: "US", lat: 40.72, lon: -73.99 },
  Toronto: { country: "CA", lat: 43.65, lon: -79.38 },
  Berlin: { country: "DE", lat: 52.52, lon: 13.41 },
  "São Paulo": { country: "BR", lat: -23.55, lon: -46.64 },
  Tokyo: { country: "JP", lat: 35.68, lon: 139.77 },
  "Cape Town": { country: "ZA", lat: -33.92, lon: 18.42 },
  Sydney: { country: "AU", lat: -33.87, lon: 151.21 },
} as const;

export const interests = {
  serious: "Long-term relationship",
  casual: "Casual dating",
  friendship: "Friendship",
} as const;

export const languages = {
  en: "English", ru: "Russian", fr: "French", de: "German",
  es: "Spanish", pt: "Portuguese", ja: "Japanese", af: "Afrikaans",
} as const;

export type Filters = {
  scope: "nearby" | "world";
  city: keyof typeof cities;
  radius: number;
  ageMin: number;
  ageMax: number;
  intent: "" | keyof typeof interests;
  language: "" | keyof typeof languages;
  verified: boolean;
};

export const defaultFilters: Filters = {
  scope: "nearby", city: "Moscow", radius: 50, ageMin: 18, ageMax: 70,
  intent: "", language: "", verified: false,
};

const within = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;

export function validFilters(filters: Filters) {
  return filters && (filters.scope === "nearby" || filters.scope === "world") &&
    Object.hasOwn(cities, filters.city) && within(filters.radius, 1, 300) &&
    within(filters.ageMin, 18, 100) && within(filters.ageMax, filters.ageMin, 100) &&
    (filters.intent === "" || Object.hasOwn(interests, filters.intent)) &&
    (filters.language === "" || Object.hasOwn(languages, filters.language)) &&
    typeof filters.verified === "boolean";
}
