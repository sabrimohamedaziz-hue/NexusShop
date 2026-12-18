UPDATE store_settings
SET value = '/brand/nexus-logo-transparent.png', updated_at = datetime('now')
WHERE key = 'logo_url' AND value = '/brand/nexus-logo.jpg';
