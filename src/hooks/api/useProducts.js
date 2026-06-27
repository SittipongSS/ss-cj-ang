import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

const mapProductFromDB = (row) => ({
  sku: row.sku,
  name: row.name,
  brand: row.brand || '',
  category: row.category,
  volume: row.volume,
  price: Number(row.price),
  unitsPerBox: row.units_per_box ? Number(row.units_per_box) : null,
  formulaName: row.formula_name || '',
  customerId: row.customer_id || null
});

const mapProductToDB = (p) => ({
  sku: p.sku,
  name: p.name,
  brand: p.brand || '',
  category: p.category,
  volume: p.volume,
  price: p.price,
  units_per_box: p.unitsPerBox ? Number(p.unitsPerBox) : null,
  formula_name: p.formulaName || '',
  customer_id: p.customerId || null
});

export function useProducts() {
  return useQuery({
    queryKey: ['products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('*').order('sku');
      if (error) throw new Error(error.message);
      return data.map(mapProductFromDB);
    },
  });
}

export function useAddProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (newProduct) => {
      const { error } = await supabase.from('products').insert(mapProductToDB(newProduct));
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ sku, updatedFields }) => {
      const { error } = await supabase.from('products').update(mapProductToDB(updatedFields)).eq('sku', sku);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (sku) => {
      const { error } = await supabase.from('products').delete().eq('sku', sku);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
  });
}
