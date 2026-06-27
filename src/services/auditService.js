import { supabase } from '../lib/supabase';

/**
 * Log an action to the audit_logs table
 * @param {Object} params
 * @param {string} params.action - 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT' | 'BULK_DELETE' | 'SHIFT' | 'COVERAGE'
 * @param {string} params.tableName - 'products' | 'forecasts' | 'purchase_orders'
 * @param {string} params.recordId - the ID/SKU of the affected record
 * @param {string} params.description - human-readable description in Thai
 * @param {Object} [params.oldData] - previous state (for UPDATE/DELETE)
 * @param {Object} [params.newData] - new state (for CREATE/UPDATE)
 */
export const logAction = async ({ action, tableName, recordId, description, oldData, newData }) => {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return; // Not logged in, skip logging

    const { error } = await supabase.from('audit_logs').insert({
      user_id: user.id,
      user_email: user.email || '',
      action,
      table_name: tableName,
      record_id: String(recordId),
      description,
      old_data: oldData || null,
      new_data: newData || null
    });

    if (error) {
      console.warn('Audit log failed (non-critical):', error.message);
    }
  } catch (err) {
    console.warn('Audit log error (non-critical):', err);
  }
};

/**
 * Fetch audit logs with optional filters
 */
export const fetchAuditLogs = async ({ limit = 100, tableName, userEmail, action } = {}) => {
  let query = supabase
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (tableName) query = query.eq('table_name', tableName);
  if (userEmail) query = query.ilike('user_email', `%${userEmail}%`);
  if (action) query = query.eq('action', action);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
};
