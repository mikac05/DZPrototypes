export const list: [
  string,
  string,
  string,
  string,
  number,
  string,
  string,
  string,
][];
type MarketPreview = {
  id: number;
  phase: string;
  ref: number;
  deadline: number;
};
type State = { markets: MarketPreview[]; featured: number };
export function load(site: string): State;
export function free(state: State, user: string): number;
