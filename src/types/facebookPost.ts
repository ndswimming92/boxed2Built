/** Mirrors POST_TOPICS in supabase/functions/_shared/facebookPost.ts. */
export type FacebookPostTopic = 'work' | 'offers' | 'proof' | 'tips';

export interface FacebookPost {
  id: string;
  organization_id: string;
  topic: FacebookPostTopic;
  source_key: string;
  /** Where the idea came from, e.g. "Gallery photo: Murphy Bed in Franklin". */
  label: string;
  message: string;
  image_url: string | null;
  image_alt: string | null;
  link_url: string | null;
  /** False when Claude was unavailable and the plain built-in wording was used. */
  drafted_by_claude: boolean;
  status: 'draft' | 'posting' | 'posted' | 'skipped';
  /** After this the post would be wrong, e.g. the coupon has ended. */
  expires_at: string | null;
  facebook_post_id: string | null;
  posted_at: string | null;
  last_error: string | null;
  google_posted_at?: string | null;
  google_post_url?: string | null;
  google_post_error?: string | null;
  created_at: string;
  updated_at: string;
}
