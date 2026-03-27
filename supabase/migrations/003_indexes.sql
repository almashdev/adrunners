-- Migration 003: Indexes

CREATE INDEX ON adrunners_campaigns(client_email);
CREATE INDEX ON adrunners_campaigns(status);
CREATE INDEX ON adrunners_inventory(zone_id);
CREATE INDEX ON adrunners_zone_maps(zone_id);
CREATE INDEX ON adrunners_invoices(campaign_id);

-- Auto-generate campaign number
CREATE SEQUENCE adrunners_campaign_seq START 1;

CREATE OR REPLACE FUNCTION adrunners_generate_campaign_number()
RETURNS TRIGGER AS $$
BEGIN
  NEW.campaign_number := 'AR-' || to_char(now(), 'YYYY') || '-' || LPAD(nextval('adrunners_campaign_seq')::text, 3, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER adrunners_campaign_number_trigger
  BEFORE INSERT ON adrunners_campaigns
  FOR EACH ROW
  WHEN (NEW.campaign_number IS NULL)
  EXECUTE FUNCTION adrunners_generate_campaign_number();

-- Auto-update updated_at on campaigns
CREATE OR REPLACE FUNCTION adrunners_update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER adrunners_campaigns_updated_at
  BEFORE UPDATE ON adrunners_campaigns
  FOR EACH ROW EXECUTE FUNCTION adrunners_update_updated_at();
