/** `h1`, or `h2:<section name>` with a name from constants/pageH2s.ts. */
export type HeadingSlot = string;

/** A heading a public page is showing in place of its built-in one. */
export interface LivePageHeading {
  page_path: string;
  slot: HeadingSlot;
  heading: string;
}

/** One row of `page_heading_options`: a possible wording of one heading on one public page. */
export interface PageHeadingOption extends LivePageHeading {
  id: string;
  organization_id: string;
  /** Why this wording could do better. */
  reason: string | null;
  is_live: boolean;
  went_live_at: string | null;
  created_at: string;
  updated_at: string;
}
