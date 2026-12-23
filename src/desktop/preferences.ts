import { settings } from "../core/features";
import { parseLibrary } from "../core/snippets";
export function preferences(input?: unknown) {
  const o = (input ?? {}) as Record<string, unknown>;
  return {
    features: settings(o.features),
    snippets: parseLibrary(JSON.stringify(o.snippets ?? [])),
    stars: Array.isArray(o.stars)
      ? [
          ...new Set(
            o.stars.filter(
              (v): v is string =>
                typeof v === "string" && /^[a-zA-Z0-9_.:-]{1,128}$/.test(v),
            ),
          ),
        ].slice(0, 500)
      : [],
    theme: o.theme === "dark" ? "dark" : o.theme === "light" ? "light" : "auto",
    compact: o.compact === true,
    version: typeof o.version === "string" ? o.version.slice(0, 40) : "",
  };
}
export type Prefs = ReturnType<typeof preferences>;
