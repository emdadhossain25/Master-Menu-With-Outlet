-- Demo data so the app is usable right after setup.
-- Wipes everything first, so it's safe to run again (dev / demo only).

TRUNCATE sale_items, sales, outlet_receipt_sequences, inventory,
         outlet_menu_items, menu_items, outlets
RESTART IDENTITY CASCADE;

INSERT INTO outlets (code, name, address) VALUES
  ('DHK-GUL', 'Gulshan Outlet',     'Road 11, Gulshan 2, Dhaka'),
  ('DHK-DHN', 'Dhanmondi Outlet',   'Road 27, Dhanmondi, Dhaka'),
  ('CTG-AGR', 'Agrabad Outlet',     'Agrabad C/A, Chattogram');

INSERT INTO menu_items (sku, name, description, category, base_price) VALUES
  ('BRG-CLS', 'Classic Beef Burger',   'Beef patty, cheddar, house sauce', 'Burgers',  450.00),
  ('BRG-CHK', 'Crispy Chicken Burger', 'Fried chicken thigh, slaw',        'Burgers',  390.00),
  ('PIZ-MRG', 'Margherita Pizza',      'Tomato, mozzarella, basil',        'Pizza',    650.00),
  ('PIZ-BBQ', 'BBQ Chicken Pizza',     'BBQ sauce, chicken, onion',        'Pizza',    780.00),
  ('SID-FRY', 'French Fries',          'Regular portion',                  'Sides',    180.00),
  ('SID-WNG', 'Chicken Wings (6 pcs)', 'Buffalo or BBQ',                   'Sides',    420.00),
  ('DRK-LMN', 'Fresh Lime Soda',       NULL,                               'Drinks',   120.00),
  ('DRK-CLD', 'Cold Coffee',           NULL,                               'Drinks',   220.00);

-- Assign items to outlets. NULL price_override = use base_price.
-- Gulshan is premium (higher prices on some items), Agrabad doesn't sell pizza.
INSERT INTO outlet_menu_items (outlet_id, menu_item_id, price_override)
SELECT o.id, m.id, x.price_override
FROM (VALUES
  ('DHK-GUL', 'BRG-CLS', 490.00),
  ('DHK-GUL', 'BRG-CHK', NULL),
  ('DHK-GUL', 'PIZ-MRG', 690.00),
  ('DHK-GUL', 'PIZ-BBQ', NULL),
  ('DHK-GUL', 'SID-FRY', NULL),
  ('DHK-GUL', 'DRK-CLD', 250.00),
  ('DHK-DHN', 'BRG-CLS', NULL),
  ('DHK-DHN', 'BRG-CHK', NULL),
  ('DHK-DHN', 'PIZ-MRG', NULL),
  ('DHK-DHN', 'SID-FRY', NULL),
  ('DHK-DHN', 'SID-WNG', NULL),
  ('DHK-DHN', 'DRK-LMN', NULL),
  ('CTG-AGR', 'BRG-CLS', 430.00),
  ('CTG-AGR', 'BRG-CHK', NULL),
  ('CTG-AGR', 'SID-FRY', 160.00),
  ('CTG-AGR', 'SID-WNG', NULL),
  ('CTG-AGR', 'DRK-LMN', NULL)
) AS x(outlet_code, sku, price_override)
JOIN outlets o    ON o.code = x.outlet_code
JOIN menu_items m ON m.sku  = x.sku;

-- Opening stock for every assignment. One low-stock row (Gulshan BBQ pizza = 3)
-- makes it easy to demo the "insufficient stock" error.
INSERT INTO inventory (outlet_id, menu_item_id, quantity)
SELECT omi.outlet_id, omi.menu_item_id,
       CASE WHEN o.code = 'DHK-GUL' AND m.sku = 'PIZ-BBQ' THEN 3 ELSE 50 END
FROM outlet_menu_items omi
JOIN outlets o    ON o.id = omi.outlet_id
JOIN menu_items m ON m.id = omi.menu_item_id;
