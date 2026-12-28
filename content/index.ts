import { CASES } from "./cases";
import { HOTFIXES } from "./hotfixes";
import { INCIDENTS } from "./incidents";

export { CASES, HOTFIXES, INCIDENTS };
export type * from "./types";

const byId = <T extends { id: string }>(list: T[]) => new Map(list.map((x) => [x.id, x]));
const incidents = byId(INCIDENTS);
const hotfixes = byId(HOTFIXES);
const cases = byId(CASES);

function must<T>(value: T | undefined, id: string): T {
  if (!value) throw new Error(`Unknown scenario ${id}`);
  return value;
}
export const getIncident = (id: string) => must(incidents.get(id), id);
export const getHotfix = (id: string) => must(hotfixes.get(id), id);
export const getCase = (id: string) => must(cases.get(id), id);
