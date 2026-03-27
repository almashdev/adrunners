-- Migration 002: RLS Policies

ALTER TABLE adrunners_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE adrunners_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE adrunners_zone_maps ENABLE ROW LEVEL SECURITY;
ALTER TABLE adrunners_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE adrunners_bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE adrunners_pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE adrunners_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE adrunners_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE adrunners_invoices ENABLE ROW LEVEL SECURITY;

-- Zones: public read
CREATE POLICY "Anyone can read zones" ON adrunners_zones
  FOR SELECT USING (true);

-- Zone maps: authenticated users only
CREATE POLICY "Authenticated users can read zone maps" ON adrunners_zone_maps
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- Inventory: authenticated users only
CREATE POLICY "Authenticated users can read inventory" ON adrunners_inventory
  FOR SELECT USING (auth.uid() IS NOT NULL);

-- Bundles: public read (active only)
CREATE POLICY "Anyone can read bundles" ON adrunners_bundles
  FOR SELECT USING (active = true);

-- Pricing rules: public read (active only)
CREATE POLICY "Anyone can read pricing rules" ON adrunners_pricing_rules
  FOR SELECT USING (active = true);

-- Campaigns: clients see their own
CREATE POLICY "Client sees own campaigns" ON adrunners_campaigns
  FOR SELECT USING (client_email = auth.jwt()->>'email');

-- Quotes: clients see their own
CREATE POLICY "Client sees own quotes" ON adrunners_quotes
  FOR SELECT USING (client_email = auth.jwt()->>'email');

-- Invoices: clients see their own
CREATE POLICY "Client sees own invoices" ON adrunners_invoices
  FOR SELECT USING (client_email = auth.jwt()->>'email');

-- Clients: each client sees only their own record
CREATE POLICY "Client sees own record" ON adrunners_clients
  FOR SELECT USING (auth_user_id = auth.uid());
