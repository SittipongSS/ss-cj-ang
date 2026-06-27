import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export function useEmployees() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { isAdmin } = useAuth();

  const fetchEmployees = useCallback(async () => {
    setLoading(true);
    const { data, error: fetchError } = await supabase
      .from('employees')
      .select('*')
      .order('employee_code', { ascending: true });

    if (fetchError) {
      console.error('Error fetching employees:', fetchError);
      setError(fetchError.message);
    } else {
      setEmployees(data || []);
      setError(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const addEmployee = async (emp) => {
    if (!isAdmin) return { success: false, error: 'Unauthorized' };
    const { data, error: insertError } = await supabase
      .from('employees')
      .insert([emp])
      .select();
    
    if (insertError) return { success: false, error: insertError.message };
    if (data && data[0]) {
      setEmployees(prev => [...prev, data[0]].sort((a, b) => (a.employee_code || '').localeCompare(b.employee_code || '')));
    }
    return { success: true };
  };

  const updateEmployee = async (id, updates) => {
    if (!isAdmin) return { success: false, error: 'Unauthorized' };
    const { data, error: updateError } = await supabase
      .from('employees')
      .update(updates)
      .eq('id', id)
      .select();
    
    if (updateError) return { success: false, error: updateError.message };
    if (data && data[0]) {
      setEmployees(prev => prev.map(e => e.id === id ? data[0] : e));
    }
    return { success: true };
  };

  const deleteEmployee = async (id) => {
    if (!isAdmin) return { success: false, error: 'Unauthorized' };
    const { error: deleteError } = await supabase
      .from('employees')
      .delete()
      .eq('id', id);
    
    if (deleteError) return { success: false, error: deleteError.message };
    setEmployees(prev => prev.filter(e => e.id !== id));
    return { success: true };
  };

  return {
    employees,
    loading,
    error,
    fetchEmployees,
    addEmployee,
    updateEmployee,
    deleteEmployee
  };
}
