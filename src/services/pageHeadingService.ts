import { supabase } from '../lib/supabase';
import type { HeadingSlot, PageHeadingOption } from '../types/pageHeading';

const TABLE = 'page_heading_options';

function fail(action: string, error: { code?: string; message: string }): never {
  console.error(`Failed to ${action}:`, error);
  if (error.code === '23505') throw new Error('That heading is already on the list for this page.');
  throw new Error(`Failed to ${action}: ${error.message}`);
}

// The organization filter is not redundant with RLS: an admin of several
// organizations could otherwise read or change them all at once.
export async function getHeadingOptions(organizationId: string): Promise<PageHeadingOption[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: true })
    .order('heading', { ascending: true });
  if (error) fail('load the headings', error);
  return (data || []) as PageHeadingOption[];
}

export async function addHeadingOption(
  organizationId: string,
  pagePath: string,
  slot: HeadingSlot,
  heading: string,
  reason: string | null = null,
): Promise<PageHeadingOption> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert({ organization_id: organizationId, page_path: pagePath, slot, heading, reason })
    .select('*')
    .single();
  if (error) fail('add the heading', error);
  return data as PageHeadingOption;
}

export async function editHeadingOption(
  organizationId: string,
  id: string,
  heading: string,
): Promise<PageHeadingOption> {
  const { data, error } = await supabase
    .from(TABLE)
    .update({ heading })
    .eq('id', id)
    .eq('organization_id', organizationId)
    .select('*')
    .maybeSingle();
  if (error) fail('save the heading', error);
  if (!data) throw new Error('Failed to save: you may not have permission to change this heading.');
  return data as PageHeadingOption;
}

export async function deleteHeadingOption(organizationId: string, id: string): Promise<void> {
  const { data, error } = await supabase
    .from(TABLE)
    .delete()
    .eq('id', id)
    .eq('organization_id', organizationId)
    .select('id');
  if (error) fail('delete the heading', error);
  if (!data?.length) throw new Error('Failed to delete: you may not have permission to change this heading.');
}

/** Puts one option live in its place on the page, or with `null` goes back to the built-in heading. */
export async function setLiveHeading(
  organizationId: string,
  pagePath: string,
  slot: HeadingSlot,
  optionId: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('set_live_page_heading', {
    p_organization_id: organizationId,
    p_page_path: pagePath,
    p_slot: slot,
    p_option_id: optionId,
  });
  if (error) fail('change the live heading', error);
}
