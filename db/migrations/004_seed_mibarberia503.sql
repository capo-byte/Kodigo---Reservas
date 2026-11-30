-- Datos de ejemplo para desarrollo; conserva los registros existentes.
INSERT INTO businesses (slug)
VALUES ('mibarberia503')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO branches (business_id, name)
SELECT b.id, 'Centro'
FROM businesses b
WHERE b.slug = 'mibarberia503'
  AND NOT EXISTS (
    SELECT 1 FROM branches br WHERE br.business_id = b.id AND br.name = 'Centro'
  )
ON CONFLICT DO NOTHING;

INSERT INTO services (business_id, branch_id, name, price_minor)
SELECT br.business_id, br.id, 'Corte', 1000
FROM businesses b
JOIN LATERAL (
  SELECT business_id, id FROM branches
  WHERE business_id = b.id AND name = 'Centro'
  ORDER BY id LIMIT 1
) br ON true
WHERE b.slug = 'mibarberia503'
  AND NOT EXISTS (
    SELECT 1 FROM services s
    WHERE s.business_id = br.business_id AND s.branch_id = br.id AND s.name = 'Corte'
  )
ON CONFLICT DO NOTHING;

SELECT id, slug FROM businesses WHERE slug = 'mibarberia503';
