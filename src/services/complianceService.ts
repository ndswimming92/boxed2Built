import { supabase } from '../lib/supabase';
import { logAction } from './auditLogService';
import type { ComplianceFacts, ItemRecord, ItemStatus } from '../types/compliance';

/** The live checks. The database refuses anyone who is not an owner. */
export async function getComplianceFacts(organizationId: string): Promise<ComplianceFacts> {
  const { data, error } = await supabase.rpc('get_compliance_facts', { p_organization_id: organizationId });
  if (error) {
    console.error('Error running compliance checks:', error);
    throw new Error(`Failed to run the live checks: ${error.message}`);
  }
  if (!data) throw new Error('Failed to run the live checks: no answer came back');
  return data as ComplianceFacts;
}

export async function getComplianceItems(organizationId: string): Promise<ItemRecord[]> {
  const { data, error } = await supabase
    .from('compliance_item_status')
    .select('id, organization_id, item_key, status, note, confirmed_at, updated_at')
    .eq('organization_id', organizationId);
  if (error) {
    console.error('Error fetching compliance items:', error);
    throw new Error(`Failed to load the checklist: ${error.message}`);
  }
  return (data || []) as ItemRecord[];
}

/**
 * Save one checklist item. Each change also goes to the activity log, which is
 * the dated record an auditor would ask for.
 */
export async function saveComplianceItem(
  organizationId: string,
  item: { key: string; title: string },
  changes: { status: ItemStatus; note: string | null; confirmed_at: string | null },
  previous: ItemRecord | undefined,
): Promise<ItemRecord> {
  const { data, error } = await supabase
    .from('compliance_item_status')
    .upsert(
      { organization_id: organizationId, item_key: item.key, ...changes },
      { onConflict: 'organization_id,item_key' },
    )
    .select('id, organization_id, item_key, status, note, confirmed_at, updated_at')
    .single();

  if (error) {
    console.error('Error saving compliance item:', error);
    throw new Error(`Failed to save: ${error.message}`);
  }

  const saved = data as ItemRecord;
  await logAction({
    actionType: previous ? 'UPDATE' : 'CREATE',
    tableName: 'compliance_item_status',
    recordId: saved.id,
    recordIdentifier: item.title,
    oldValues: previous
      ? { status: previous.status, note: previous.note, confirmed_at: previous.confirmed_at }
      : null,
    newValues: { ...changes },
    organizationId,
  });
  return saved;
}
