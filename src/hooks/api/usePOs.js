import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

const mapPOFromDB = (row) => ({
  id: row.id,
  poNumber: row.po_number,
  productSku: row.product_sku,
  productName: row.product_name,
  quantity: row.quantity,
  pricePerUnit: Number(row.price_per_unit),
  orderDate: row.order_date,
  deliveryDate: row.delivery_date,
  deliveryMonth: row.delivery_month,
  quoteRef: row.quote_ref || '',
  splitFromPoNumber: row.split_from_po_number || '',
  originalQuantity: row.original_quantity !== null && row.original_quantity !== undefined ? Number(row.original_quantity) : Number(row.quantity)
});

export function usePOs() {
  return useQuery({
    queryKey: ['pos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('purchase_orders').select('*');
      if (error) throw new Error(error.message);
      return data.map(mapPOFromDB);
    },
  });
}
