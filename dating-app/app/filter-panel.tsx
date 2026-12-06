"use client";

import { useState } from "react";
import { cities, defaultFilters, interests, languages, type Filters } from "./feed-filters";

export function FilterPanel({ current, busy, onApply }: {
  current: Filters;
  busy: boolean;
  onApply: (filters: Filters) => void;
}) {
  const [values, setValues] = useState(current);
  function change<K extends keyof Filters>(key: K, value: Filters[K]) {
    setValues(previous => ({ ...previous, [key]: value }));
  }
  return (
    <form className="filter-panel" aria-label="Feed filters" onSubmit={event => {
      event.preventDefault();
      onApply(values.scope === "world" ? { ...values, radius: values.radius || defaultFilters.radius } : values);
    }}>
      <label>Search area
        <select value={values.scope} onChange={event => change("scope", event.currentTarget.value as Filters["scope"])}>
          <option value="nearby">Nearby</option><option value="world">Worldwide</option>
        </select>
      </label>
      {values.scope === "nearby" && <>
        <label>Search city
          <select value={values.city} onChange={event => change("city", event.currentTarget.value as Filters["city"])}>
            {Object.keys(cities).map(city => <option key={city}>{city}</option>)}
          </select>
        </label>
        <label>Radius (km)
          <input required type="number" min={1} max={300} value={values.radius || ""} onChange={event => change("radius", event.currentTarget.valueAsNumber)} />
        </label>
      </>}
      <label>Minimum age
        <input required type="number" min={18} max={100} value={values.ageMin || ""} onChange={event => change("ageMin", event.currentTarget.valueAsNumber)} />
      </label>
      <label>Maximum age
        <input required type="number" min={values.ageMin || 18} max={100} value={values.ageMax || ""} onChange={event => change("ageMax", event.currentTarget.valueAsNumber)} />
      </label>
      <label>Looking for
        <select value={values.intent} onChange={event => change("intent", event.currentTarget.value as Filters["intent"])}>
          <option value="">Any goal</option>
          {Object.entries(interests).map(([code, label]) => <option value={code} key={code}>{label}</option>)}
        </select>
      </label>
      <label>Language
        <select value={values.language} onChange={event => change("language", event.currentTarget.value as Filters["language"])}>
          <option value="">Any language</option>
          {Object.entries(languages).map(([code, label]) => <option value={code} key={code}>{label}</option>)}
        </select>
      </label>
      <label className="filter-check"><input type="checkbox" checked={values.verified} onChange={event => change("verified", event.currentTarget.checked)} /> Verified photos only</label>
      <button type="button" className="text-button" disabled={busy} onClick={() => setValues(defaultFilters)}>Reset filters</button>
      <button type="submit" className="primary" disabled={busy}>Apply filters</button>
    </form>
  );
}
