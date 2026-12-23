# Prevod

PWA for translating phrases and memorizing foreign words. MVP uses manual translation input; the translation layer is ready for an AI HTTP API later.

Each native (UI) language has its own dictionaries. Example: UI Russian + English word → English–Russian dictionary. Switch UI to Spanish → English–Spanish dictionary.

## Run

```bash
cp .env.example .env   # fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```

Build: `npm run build` · Preview: `npm run preview`

GitHub Pages path: `https://uncledikar.github.io/prevod/`

## Supabase

1. Create a project at [https://supabase.com/dashboard](https://supabase.com/dashboard).
2. **Project Settings → API**: copy Project URL and anon public key into `.env` and into GitHub Actions secrets `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
3. **SQL Editor → New query**: paste all of [`supabase/schema.sql`](supabase/schema.sql) → **Run**.
4. **Authentication → Providers → Google**: enable, paste Client ID + Secret from Google Cloud.
5. **Authentication → URL Configuration**:
   - Site URL: `https://uncledikar.github.io/prevod/`
   - Redirect URLs: `https://uncledikar.github.io/prevod/**` and `http://localhost:5173/**`

Google OAuth client (Web):
- Authorized JavaScript origins: `https://uncledikar.github.io`, `http://localhost:5173`
- Redirect URI: the callback shown in Supabase (`https://<project>.supabase.co/auth/v1/callback`)

## Deploy

Push `main`. Repo **Settings → Pages → Source** must be **GitHub Actions** (not “Deploy from a branch”).

## AI later

Leave `VITE_TRANSLATION_API_URL` empty for MVP. When a subscription exists, set it to a backend proxy that accepts:

```json
{ "text": "", "sourceLang": "en", "targetLang": "ru", "context": "", "maxVariants": 10 }
```

and returns:

```json
{ "variants": [{ "translation": "", "explanation": "", "examples": [""] }] }
```

The model should stay close to the original meaning, respect grammar and user context, and return up to 10 translations. No dialogue.
