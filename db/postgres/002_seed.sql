-- Roles ---------------------------------------------------------------------
INSERT INTO public.roles (name, slug, description, is_system) VALUES
  ('Super Admin', 'super_admin', 'Complete system control, global settings, administrators, security and audit access.', 1),
  ('Store Admin', 'store_admin', 'Day-to-day store operations across products, orders, customers, coupons and support.', 1),
  ('Order Manager', 'order_manager', 'Order processing, payment verification and fulfilment.', 1),
  ('Product Manager', 'product_manager', 'Catalog, categories, product availability and pricing.', 1),
  ('Support Agent', 'support_agent', 'Customer support tickets and replies.', 1)
ON CONFLICT (slug) DO NOTHING;

-- Permissions ----------------------------------------------------------------
INSERT INTO public.permissions (name, slug, description) VALUES
  ('View dashboard', 'dashboard.view', 'Access the administration dashboard.'),
  ('Manage products', 'products.manage', 'Create, edit and archive products and digital stock.'),
  ('Manage categories', 'categories.manage', 'Create and edit categories.'),
  ('Manage orders', 'orders.manage', 'View and process orders, fulfil deliveries and add notes.'),
  ('Verify payments', 'payments.verify', 'Review and approve or reject manual payments.'),
  ('Manage customers', 'customers.manage', 'View customer profiles and suspend accounts.'),
  ('Manage coupons', 'coupons.manage', 'Create and manage discount coupons.'),
  ('Manage support', 'support.manage', 'Reply to support tickets and change ticket status.'),
  ('Manage store settings', 'settings.manage', 'Manage storefront content and store configuration.'),
  ('View reports', 'reports.view', 'View sales and revenue reports.'),
  ('Manage administrators', 'admins.manage', 'Create, edit, suspend and assign roles to administrators.'),
  ('Manage roles', 'roles.manage', 'Create roles and change role permissions.'),
  ('View audit logs', 'audit.view', 'Read the immutable audit trail.'),
  ('Manage security', 'security.manage', 'Manage security configuration and active sessions.'),
  ('View financials', 'finance.view', 'View financial overview and payment statistics.'),
  ('Manage system', 'system.manage', 'Global settings, maintenance mode and system monitoring.')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r CROSS JOIN public.permissions p WHERE r.slug = 'super_admin'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r JOIN public.permissions p ON p.slug IN (
  'dashboard.view', 'products.manage', 'categories.manage', 'orders.manage',
  'payments.verify', 'customers.manage', 'coupons.manage', 'support.manage',
  'settings.manage', 'reports.view'
) WHERE r.slug = 'store_admin'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r JOIN public.permissions p ON p.slug IN (
  'dashboard.view', 'orders.manage', 'payments.verify', 'reports.view', 'customers.manage'
) WHERE r.slug = 'order_manager'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r JOIN public.permissions p ON p.slug IN (
  'dashboard.view', 'products.manage', 'categories.manage'
) WHERE r.slug = 'product_manager'
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM public.roles r JOIN public.permissions p ON p.slug IN (
  'dashboard.view', 'support.manage'
) WHERE r.slug = 'support_agent'
ON CONFLICT DO NOTHING;

-- Categories -----------------------------------------------------------------
INSERT INTO public.categories (name, slug, description, accent_color, sort_order) VALUES
  ('Gaming Subscriptions', 'gaming-subscriptions', 'Game memberships, battle passes and recurring digital subscriptions.', '#536DFE', 10),
  ('Fortnite', 'fortnite', 'Fortnite digital items and subscriptions.', '#895BFF', 20),
  ('Gift Cards', 'gift-cards', 'Digital gaming gift cards and wallet credit.', '#31D0AA', 30),
  ('PlayStation', 'playstation', 'PlayStation digital products and memberships.', '#536DFE', 40),
  ('Xbox', 'xbox', 'Xbox digital products and memberships.', '#31D0AA', 50),
  ('PC Gaming', 'pc-gaming', 'PC game keys, memberships and digital software.', '#895BFF', 60),
  ('Digital Products', 'digital-products', 'Other digital gaming goods and add-ons.', '#F4B860', 70)
ON CONFLICT (slug) DO NOTHING;

-- Initial product ------------------------------------------------------------
INSERT INTO public.products (
  category_id, name, slug, short_description, description,
  price_minor, compare_at_price_minor, currency, product_type, platform, region,
  eligibility, delivery_time, refund_policy, subscription_duration, billing_terms,
  activation_process, delivery_type, stock_quantity, availability, image_url,
  is_featured, is_archived
) VALUES (
  (SELECT id FROM public.categories WHERE slug = 'gaming-subscriptions'),
  'Fortnite Crew — 1 Month',
  'fortnite-crew-1-month',
  'Fortnite Crew subscription offer for eligible customers. Check platform, region, eligibility, billing, and activation conditions before purchase.',
  E'Fortnite Crew is a recurring subscription from Epic Games. This listing is for one month of Fortnite Crew for an eligible Fortnite account.\n\nWhat you should know before ordering:\n• Eligibility, supported platforms, regional availability, included benefits, billing, renewal and cancellation are controlled by Epic Games and can change.\n• Check the official Fortnite Crew page for your country, platform and account eligibility before buying.\n• NEXUS SHOP is an independent retailer and is not affiliated with or endorsed by Epic Games.\n• Fulfilment is manual unless a verified integration is configured. No automatic activation is claimed.\n• We never sell, buy or transfer gaming accounts.\n\nAfter payment is verified, our team will contact you with the next steps using the email on your order. Never share your Epic Games password with anyone.',
  20000, NULL, 'TND', 'subscription', 'Epic Games / Fortnite', 'Check availability for your country',
  'You need an eligible Epic Games account and a Fortnite installation on a supported platform. Eligibility is determined by Epic Games.',
  'Manual fulfilment after payment verification',
  'Contact support before ordering if you are unsure about eligibility. Delivered digital goods are generally non-refundable except where required by law or where we fail to deliver.',
  '1 month',
  'Renewal and billing are managed by Epic Games on the customer Epic account. NEXUS SHOP does not control renewal, cancellation or account billing.',
  'Manual delivery: after payment verification our team contacts you with the eligible subscription arrangement. We do not claim automatic activation.',
  'manual', NULL, 'in_stock', '/products/fortnite-crew.png', 1, 0
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.product_images (product_id, url, alt_text, sort_order)
SELECT p.id, p.image_url, 'Fortnite Crew artwork', 0
FROM public.products p
WHERE p.slug = 'fortnite-crew-1-month'
  AND NOT EXISTS (SELECT 1 FROM public.product_images pi WHERE pi.product_id = p.id);

-- Store configuration --------------------------------------------------------
INSERT INTO public.store_settings (key, value) VALUES
  ('store_name', 'NEXUS SHOP'),
  ('tagline', 'LEVEL UP YOUR GAME.'),
  ('logo_url', '/brand/nexus-logo-transparent.png'),
  ('contact_email', 'support@nexusshop.example'),
  ('support_email', 'support@nexusshop.example'),
  ('phone', ''),
  ('address', ''),
  ('social_instagram', ''),
  ('social_x', ''),
  ('social_tiktok', ''),
  ('social_discord', ''),
  ('currency', 'TND'),
  ('currency_symbol', 'DT'),
  ('currency_exponent', '3'),
  ('tax_rate', '0'),
  ('tax_note', 'Tax is not configured. Add applicable tax settings in the administration area.'),
  ('announcement', 'Digital delivery. Manual payment verification. Support is available through the contact page.'),
  ('global_notification', ''),
  ('hero_eyebrow', 'DIGITAL GAMING RETAILER'),
  ('hero_title', 'LEVEL UP YOUR GAME.'),
  ('hero_subtitle', 'Your destination for gaming subscriptions and digital products.'),
  ('hero_primary_label', 'EXPLORE STORE'),
  ('hero_primary_href', '/store'),
  ('hero_secondary_label', 'VIEW SPECIAL OFFERS'),
  ('hero_secondary_href', '/deals'),
  ('meta_description', 'NEXUS SHOP is an independent digital gaming retailer for subscriptions, gift cards and digital products.'),
  ('maintenance_mode', 'false'),
  ('maintenance_message', 'NEXUS SHOP is temporarily unavailable for maintenance. Please check back soon.'),
  ('session_hours', '168'),
  ('lockout_threshold', '8'),
  ('lockout_minutes', '15'),
  ('email_verification_required', 'false'),
  ('payment_bank_name', ''),
  ('payment_account_name', ''),
  ('payment_account_number', ''),
  ('payment_iban', ''),
  ('payment_instructions', 'Bank transfer details have not been configured yet. Please contact support before making a payment.'),
  ('terms_content', E'NEXUS SHOP TERMS AND CONDITIONS\n\nLast updated: configure in Store Settings\n\n1. About this store\nNEXUS SHOP is an independent digital gaming retailer. We are not an official partner of Epic Games, Fortnite, PlayStation, Xbox or any other publisher unless expressly stated in writing.\n\n2. Accounts\nYou are responsible for keeping your account credentials secure and for the information you provide at checkout. We never ask for your gaming account password.\n\n3. Products and pricing\nProduct descriptions, eligibility, platform and region information are shown on each product page. Prices are displayed in the configured store currency and include applicable tax only where explicitly stated. We may correct pricing errors before fulfilling an order.\n\n4. Orders and payment\nOrders remain pending until payment is verified. Manual payment submissions may require review. We may cancel an order if payment cannot be verified or if the product is unavailable.\n\n5. Digital delivery\nDigital delivery information is shown on the product page and in your order. Delivery is manual unless a verified integration is configured. Do not share delivered codes or instructions.\n\n6. Prohibited items\nWe do not sell, buy or transfer gaming accounts.\n\n7. Liability\nNothing in these terms excludes rights that cannot be excluded by law. To the extent permitted by law, our liability is limited to the amount paid for the affected order.\n\n8. Contact and governing law\nAdd the seller legal name, registered address, contact details and governing jurisdiction in Store Settings before accepting live orders.'),
  ('privacy_content', E'NEXUS SHOP PRIVACY POLICY\n\nLast updated: configure in Store Settings\n\n1. Information we collect\nWe collect account details (name, email), order details, support messages, delivery notes and technical security information such as IP address and user-agent used for authentication and audit records.\n\n2. Payments\nWe do not store raw card numbers or CVVs. If a card provider is enabled, payment data is handled by that provider. Manual payment references and proof submitted by customers are stored for verification.\n\n3. How we use information\nWe use information to operate your account, process orders, provide support, prevent fraud, meet legal obligations and improve security. We do not sell personal information.\n\n4. Cookies\nWe use essential cookies for sessions, cart identity and CSRF protection.\n\n5. Retention\nOrder and audit records may be retained for legal, accounting and security purposes. Account data can be deleted where no legal obligation requires retention.\n\n6. Your choices\nContact support to request access, correction or deletion of your information, subject to applicable law.\n\n7. Security\nPasswords are hashed and access is role-controlled. No system is perfectly secure; report suspected issues privately.\n\n8. Contact\nAdd the business privacy contact, registered address and any required regulator details in Store Settings.'),
  ('refund_content', E'NEXUS SHOP REFUND POLICY\n\nLast updated: configure in Store Settings\n\n1. Digital products\nDigital products can be non-refundable once delivered, except where required by law or where NEXUS SHOP fails to deliver the product shown.\n\n2. Before delivery\nContact support as soon as possible if an order is wrong or no longer wanted. Unfulfilled orders may be cancelled at our discretion. Payment fees may be deducted where permitted by law.\n\n3. Failed or incorrect delivery\nIf a code or manual delivery is invalid, do not use it. Contact support with your order number so we can investigate. We may ask the provider to verify the issue.\n\n4. Eligibility mistakes\nCheck platform, region and account eligibility before ordering. Refunds are not guaranteed for purchases made on an incompatible account or region. We will still review every request fairly.\n\n5. How to request a refund\nOpen a support ticket from My Account or the Contact page with the order number and the reason. We aim to respond within the time stated in Store Settings once support hours are configured.\n\n6. Statutory rights\nNothing in this policy limits mandatory consumer rights in your jurisdiction.\n\n7. Business details\nAdd the seller legal name, address, support hours and any required jurisdiction-specific cancellation notices in Store Settings.')
ON CONFLICT (key) DO NOTHING;

-- Special offer banner -------------------------------------------------------
INSERT INTO public.promotions (eyebrow, title, subtitle, image_url, cta_label, cta_href, starts_at, ends_at, is_active, sort_order)
SELECT 'FEATURED DIGITAL PRODUCT', 'FORTNITE CREW IS LIVE', 'One month. Manual fulfilment. Check eligibility, region and billing terms before you buy.', p.image_url, 'VIEW PRODUCT', '/product/fortnite-crew-1-month', NOW(), NULL, 1, 10
FROM public.products p
WHERE p.slug = 'fortnite-crew-1-month'
  AND NOT EXISTS (SELECT 1 FROM public.promotions);

-- Payment provider structure -------------------------------------------------
INSERT INTO public.payment_providers (slug, name, description, is_manual, is_enabled, credentials_configured, config_json) VALUES
  ('manual_bank_transfer', 'Manual bank transfer', 'The customer pays by bank transfer and submits a reference. An authorized administrator verifies the payment.', 1, 1, 0, NULL)
ON CONFLICT (slug) DO NOTHING;
