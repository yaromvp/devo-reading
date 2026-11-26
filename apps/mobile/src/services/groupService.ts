import { supabase } from '../lib/supabase';

export async function joinGroupByCode(inviteCode: string) {
  return supabase.rpc('join_group_by_code', { p_invite_code: inviteCode });
}

export async function getGroupPastoralSummary(groupId: string) {
  return supabase.rpc('get_group_pastoral_summary', { p_group_id: groupId });
}
