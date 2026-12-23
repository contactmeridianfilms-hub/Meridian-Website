# Meridian Films website

- `content/blog/` holds the articles. `content/settings/contact.json` holds the phone, address and hours. Both are edited at https://meridianfilms.co.in/admin/
- `src/` holds the design. `build.mjs` turns everything into the finished site.
- Every saved change is published by Cloudflare (Worker `muddy-thunder-c2cd`), which runs `npx wrangler deploy`.
- If a change has a mistake, the build stops with a message and the live site stays as it was.
