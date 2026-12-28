export interface ObjectOut {
  slug: string;
  name: string;
  object_type: string;
  ra_deg: number | null;
  dec_deg: number | null;
  magnitude: number | null;
  constellation: string | null;
  source: string | null;
}