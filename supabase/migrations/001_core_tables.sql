-- Migration 001: Core Tables

CREATE TABLE adrunners_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid,
  email text NOT NULL UNIQUE,
  name text,
  company_name text,
  phone text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE adrunners_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  city text,
  active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE adrunners_zone_maps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid REFERENCES adrunners_zones(id),
  file_url text NOT NULL,
  file_type text NOT NULL,   -- 'image' | 'pdf'
  label text,
  uploaded_at timestamptz DEFAULT now()
);

CREATE TABLE adrunners_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id uuid REFERENCES adrunners_zones(id),
  format text NOT NULL,      -- 'door_hanger' | 'flyer' | 'postcard'
  side text NOT NULL,        -- 'front' | 'back'
  slot_size text NOT NULL,   -- 'full' | 'half' | 'quarter'
  total_slots integer NOT NULL DEFAULT 1,
  slots_remaining integer NOT NULL DEFAULT 1,
  price_cad numeric,
  active boolean DEFAULT true,
  notes text
);

CREATE TABLE adrunners_bundles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  includes jsonb,
  price_cad numeric NOT NULL,
  stripe_price_id text,
  active boolean DEFAULT true
);

CREATE TABLE adrunners_pricing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,        -- 'printing' | 'distribution' | 'bundle'
  format text,               -- 'door_hanger' | 'flyer' | 'postcard'
  quantity_min integer,
  quantity_max integer,
  price_per_unit_cad numeric,
  flat_price_cad numeric,
  active boolean DEFAULT true
);

CREATE TABLE adrunners_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_number text UNIQUE,
  client_id uuid REFERENCES adrunners_clients(id),
  client_email text NOT NULL,
  status text NOT NULL DEFAULT 'received',
  campaign_type text NOT NULL,  -- 'printing' | 'distribution' | 'bundle'
  zones jsonb,
  format text,
  quantity integer,
  artwork_url text,
  artwork_status text DEFAULT 'pending',  -- 'pending' | 'uploaded' | 'approved' | 'rejected'
  bundle_id uuid REFERENCES adrunners_bundles(id),
  total_cad numeric,
  stripe_payment_intent_id text,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE adrunners_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_email text NOT NULL,
  client_name text,
  zones jsonb,
  format text,
  quantity integer,
  campaign_type text,
  status text DEFAULT 'pending',  -- 'pending' | 'sent' | 'accepted' | 'declined'
  quoted_amount_cad numeric,
  valid_until date,
  notes text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE adrunners_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid REFERENCES adrunners_campaigns(id),
  client_email text NOT NULL,
  amount_cad numeric NOT NULL,
  status text DEFAULT 'pending',  -- 'pending' | 'sent' | 'paid'
  due_date date,
  paid_at timestamptz,
  stripe_payment_intent_id text,
  created_at timestamptz DEFAULT now()
);
