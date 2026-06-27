import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

const mapForecastFromDB = (row) => ({
  id: row.id,
  productSku: row.product_sku,
  productName: row.product_name,
  month: row.month,
  quantity: row.quantity,
  version: row.version,
  updatedAt: row.updated_at,
  history: row.history || [],
  originalMonth: row.original_month,
  effectiveMonth: row.effective_month,
  shiftNote: row.shift_note
});

export function useForecasts() {
  return useQuery({
    queryKey: ['forecasts'],
    queryFn: async () => {
      const { data, error } = await supabase.from('forecasts').select('*');
      if (error) throw new Error(error.message);
      
      const fetched = data.map(mapForecastFromDB);
      return fetched;
    },
  });
}

export function useDeleteForecast() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id) => {
      const { error } = await supabase.from('forecasts').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['forecasts'] });
    },
  });
}
