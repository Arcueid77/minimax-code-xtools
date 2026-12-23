export const modules = [
  "alerts",
  "diagnostics",
  "agents",
  "import",
  "memory",
  "snippets",
] as const;
export type Feature = (typeof modules)[number];
export type Lang = "auto" | "zh" | "en";
export const limits = {
  cache: 30,
  turn: 80000,
  repeat: 4,
  failed: 3,
  idle: 180,
  slow: 90,
  agent: 50000,
  context: 90,
};
export type Rule = keyof typeof limits;
export type Policy = { enabled: boolean; threshold: number; cooldown: number };
export type Settings = {
  safe: boolean;
  recordUsage: boolean;
  recordPrompts: boolean;
  lang: Lang;
  disabled: Feature[];
  rules: Record<Rule, Policy>;
};
export const rules = Object.keys(limits) as Rule[];
export function settings(input?: unknown): Settings {
  const s = input as Partial<Settings> | undefined;
  return {
    safe: s?.safe === true,
    recordUsage: s?.recordUsage !== false,
    recordPrompts: s?.recordPrompts === true,
    lang: s?.lang === "en" || s?.lang === "zh" ? s.lang : "auto",
    disabled: modules.filter(
      (m) => Array.isArray(s?.disabled) && s.disabled.includes(m),
    ),
    rules: Object.fromEntries(
      rules.map((key) => {
        const item = s?.rules?.[key],
          max = ["context", "cache"].includes(key) ? 100 : 1e9;
        return [
          key,
          {
            enabled: item?.enabled !== false,
            threshold: positive(item?.threshold, limits[key], max),
            cooldown: positive(item?.cooldown, 60, 86400),
          },
        ];
      }),
    ) as Settings["rules"],
  };
}
function positive(v: unknown, fallback: number, max: number) {
  return typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v <= max
    ? v
    : fallback;
}
export function enabled(s: Settings, id: Feature) {
  return !s.safe && !s.disabled.includes(id);
}
export function language(s: Settings, locale = "zh") {
  return s.lang === "auto" ? (/^en/i.test(locale) ? "en" : "zh") : s.lang;
}
export type Dispose = () => void;
type Unit = {
  id: Feature;
  needs?: Feature[];
  supported?: () => boolean;
  start: () => void | Dispose;
};
export class FeatureManager {
  private units = new Map<Feature, Unit>();
  private active = new Map<Feature, Dispose>();
  private blocked = new Set<Feature>();
  register(unit: Unit) {
    if (this.units.has(unit.id)) throw new Error("duplicate feature");
    this.units.set(unit.id, unit);
    return this;
  }
  has(id: Feature) {
    return this.active.has(id);
  }
  reconcile(s: Settings) {
    this.blocked.clear();
    const requested = new Set<Feature>();
    const visit = (id: Feature, path: Feature[]): boolean => {
      const u = this.units.get(id);
      if (!u || !enabled(s, id) || path.includes(id)) return false;
      if (requested.has(id)) return true;
      try {
        if (u.supported && !u.supported()) return false;
      } catch {
        return false;
      }
      if (u.needs && !u.needs.every((n) => visit(n, [...path, id])))
        return false;
      requested.add(id);
      return true;
    };
    for (const id of this.units.keys()) visit(id, []);
    for (const id of [...this.active.keys()].reverse())
      if (!requested.has(id)) this.stop(id);
    for (const id of requested) {
      if (this.active.has(id)) continue;
      const u = this.units.get(id)!;
      if (u.needs?.some((n) => !this.has(n))) continue;
      try {
        this.active.set(id, u.start() || (() => {}));
      } catch {
        this.blocked.add(id);
      }
    }
    return [...this.units.keys()].filter(
      (id) => enabled(s, id) && (!this.has(id) || this.blocked.has(id)),
    );
  }
  private stop(id: Feature) {
    const off = this.active.get(id);
    this.active.delete(id);
    try {
      off?.();
    } catch {
      /* isolate cleanup failures */
    }
  }
  dispose() {
    for (const id of [...this.active.keys()].reverse()) this.stop(id);
  }
}
