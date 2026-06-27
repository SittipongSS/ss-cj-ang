-- 1. Add current_stock to components
ALTER TABLE components ADD COLUMN IF NOT EXISTS current_stock NUMERIC DEFAULT 0;

-- 2. Create inventory_movements table
CREATE TABLE IF NOT EXISTS inventory_movements (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    component_id UUID NOT NULL REFERENCES components(id) ON DELETE CASCADE,
    movement_type TEXT NOT NULL CHECK (movement_type IN ('in', 'out', 'auto_deduct')),
    quantity NUMERIC NOT NULL CHECK (quantity > 0),
    reference_id TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    created_by TEXT DEFAULT 'system'
);

-- Index for faster querying
CREATE INDEX IF NOT EXISTS idx_inv_mov_component ON inventory_movements(component_id);

-- 3. Enable RLS
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;

-- 4. Set RLS Policies (Allow all for now to support both Auth and Anon)
DROP POLICY IF EXISTS "Allow all access to inventory_movements" ON inventory_movements;
CREATE POLICY "Allow all access to inventory_movements" ON inventory_movements FOR ALL USING (true) WITH CHECK (true);

-- 5. Create RPC function to record movement and update stock in a single transaction
-- This prevents race conditions and ensures data integrity
CREATE OR REPLACE FUNCTION record_inventory_movement(
    p_component_id UUID,
    p_movement_type TEXT,
    p_quantity NUMERIC,
    p_reference_id TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
) RETURNS void AS $$
BEGIN
    -- 1. Insert the movement record
    INSERT INTO inventory_movements (component_id, movement_type, quantity, reference_id, notes)
    VALUES (p_component_id, p_movement_type, p_quantity, p_reference_id, p_notes);

    -- 2. Update the component stock
    IF p_movement_type = 'in' THEN
        UPDATE components SET current_stock = current_stock + p_quantity WHERE id = p_component_id;
    ELSIF p_movement_type IN ('out', 'auto_deduct') THEN
        UPDATE components SET current_stock = current_stock - p_quantity WHERE id = p_component_id;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Grant execute to everyone (for anon testing)
GRANT EXECUTE ON FUNCTION record_inventory_movement(UUID, TEXT, NUMERIC, TEXT, TEXT) TO public;
GRANT EXECUTE ON FUNCTION record_inventory_movement(UUID, TEXT, NUMERIC, TEXT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION record_inventory_movement(UUID, TEXT, NUMERIC, TEXT, TEXT) TO authenticated;
