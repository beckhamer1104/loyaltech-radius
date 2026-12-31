# LoyalTech MKS Native V4.5
The approved 190 × 98 CSS px card uses a 55 px QR (quiet zone retained), embedded Manrope, adaptive quota/duration, and separate diagonal agent and price/footer colors. F4 landscape uses 6 × 7 cards (42 per sheet) with 5 mm margins and 2 mm gaps; print at 100% with background graphics enabled.
- Company settings: WiFi name, slogan, support phone and login URL. Company logo remains the existing logo setting.
- Hotspot Agent: diagonal color for each existing agent ID; automatic hash palette if unset.
- Hotspot Profile: price/footer color per selling-price nominal; automatic palette if unset. Profiles with identical prices share a color.
- Admin and agent print use fresh authenticated settings. Agent endpoint returns only its own color mapping, not other agent IDs.
- Settings live in three separate private JSON files under /var/data/salfanet/mks-v45, written atomically by the backend. No database schema changes. Include /var/data/salfanet in backups and keep this directory on persistent storage. The backend process must have write permission there.
- Existing templates, thermal printing, voucher generation, dashboards and local/remote authentication are unchanged. Native template ID remains the existing V4.2 identifier for saved selections.
- Configure the login URL to the intended hotspot before printing; the QR encodes voucher credentials only for that configured hotspot. Test real printed QR readability before mass printing.
