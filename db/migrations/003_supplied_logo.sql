UPDATE store_settings
SET value = '/brand/nexus-logo.jpg', updated_at = datetime('now')
WHERE key = 'logo_url' AND value = '/brand/nexus-mark.svg';
