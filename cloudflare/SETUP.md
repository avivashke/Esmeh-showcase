# Cloudflare Named Tunnel + Zero Trust Access Setup (Esmeh)

This setup replaces the temporary random `trycloudflare.com` quick tunnel with a **permanent Cloudflare Named Tunnel** protected in front by **Cloudflare Access (Zero Trust)** so **only** `owner@example.com` and `partner@example.com` can even reach your Asus PC (on top of Esmeh's own per-device password login).

> **Important:** Never commit your tunnel token or `brain/data/tunnel_token.txt` to git. `.gitignore` already ignores `brain/data/` and `tunnel_token*`.

---

## Step 1 — Create a Named Tunnel in Cloudflare Zero Trust

1. Open **Cloudflare Zero Trust Dashboard**: <https://one.dash.cloudflare.com/>
2. Go to **Networks → Tunnels → Create a tunnel**.
3. Select **Cloudflared** → Click **Next**.
4. Tunnel name: `esmeh-home-brain` → Click **Save tunnel**.
5. Copy the **Tunnel Token** (the long base64 string right after `--token ...` in the install command).
6. Save the token locally on your Asus PC **outside git**, in one of two ways:
   - **Recommended (local file):** create `C:\Users\aviva\Desktop\Esmeh\brain\data\tunnel_token.txt` containing ONLY the token on a single line.
   - **Or environment variable:** `setx CLOUDFLARE_TUNNEL_TOKEN "<YOUR_TOKEN>"`
7. Also save your fixed hostname in `C:\Users\aviva\Desktop\Esmeh\brain\data\public_url.txt` (single line, no trailing slash), e.g.:
   ```text
   https://esmeh.YOUR-DOMAIN.com
   ```
   *(Or set `ESMEH_PUBLIC_URL=https://esmeh.YOUR-DOMAIN.com`.)*
8. In the same Tunnel page, open the **Public Hostname** tab → **Add a public hostname**:
   - **Subdomain:** `esmeh`
   - **Domain:** `<your Cloudflare domain>`
   - **Service Type:** `HTTP`
   - **URL:** `127.0.0.1:8000` (matching `ESMEH_PORT`)
   - Click **Save hostname**.

---

## Step 2 — Configure Cloudflare Access (Zero Trust) — Allow Only Aviv & Yuli

### Option A: Via Cloudflare Zero Trust Dashboard (UI)

1. First confirm One-Time PIN is enabled:
   - Go to **Settings → Authentication → Login methods**.
   - Ensure **One-time PIN** is listed (enabled by default).
2. Create the Access Application:
   - Go to **Access → Applications → Add an application → Self-hosted**.
   - **Application name:** `Esmeh Home Pet Monitor`
   - **Session Duration:** `24 hours` (or `1 month` if you prefer fewer PIN emails on the tablet)
   - **Application domain:**
     - Subdomain: `esmeh`
     - Domain: `<your Cloudflare domain>`
     - Path: *(leave empty — protects the ENTIRE site, including `/api/*`, `/ws/*`, streams, clips, recordings, and all pages!)*
   - **Identity providers:** Select **One-time PIN** only (and enable **Instant Auth** / auto-redirect).
   - Click **Next**.
3. Add the **Allow** Policy:
   - **Policy name:** `Allow Aviv and Yuli Only`
   - **Action:** `Allow`
   - **Include rule:**
     - Selector: **Emails**
     - Value: `owner@example.com`, `partner@example.com`
   - Click **Next** → **Add application**.
4. Any other email or unauthenticated visitor receives Cloudflare's Access block page and **never reaches your Asus PC**.

### Option B: Via Cloudflare REST API (PowerShell / Bash)

Replace `ACCOUNT_ID`, `CF_API_TOKEN` (with **Zero Trust: Edit** permission), `esmeh.YOUR-DOMAIN.com`, and `ONE_TIME_PIN_IDP_ID` (from `GET /accounts/$ACCOUNT_ID/access/identity_providers`):

```bash
# 1. Find your One-time PIN Identity Provider ID
curl -sS "https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/access/identity_providers" \
  -H "Authorization: Bearer ${CF_API_TOKEN}" | jq '.result[] | select(.type=="onetimepin") | .id'

# 2. Create the Self-Hosted Access Application
APP_ID=$(curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/access/apps" \
  -H "Authorization: Bearer ${CF_API_TOKEN}" \
  -H "Content-Type: application/json" \
  --data '{
    "name": "Esmeh Home Pet Monitor",
    "domain": "esmeh.YOUR-DOMAIN.com",
    "type": "self_hosted",
    "session_duration": "24h",
    "auto_redirect_to_identity": true,
    "http_only_cookie_attribute": true,
    "same_site_cookie_attribute": "lax",
    "allowed_idps": ["'"${ONE_TIME_PIN_IDP_ID}"'"]
  }' | jq -r '.result.id')

# 3. Attach the Allow Policy for Aviv & Yuli ONLY
curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/access/apps/${APP_ID}/policies" \
  -H "Authorization: Bearer ${CF_API_TOKEN}" \
  -H "Content-Type: application/json" \
  --data '{
    "name": "Allow Aviv and Yuli Only",
    "decision": "allow",
    "precedence": 1,
    "include": [
      {"email": {"email": "owner@example.com"}},
      {"email": {"email": "partner@example.com"}}
    ]
  }'
```

---

## Step 3 — Start Esmeh Local Brain

Run `start-brain.bat` on your Asus PC. It will:
1. Bind `uvicorn` strictly to **`127.0.0.1`** (not `0.0.0.0`, so no LAN/WAN direct access).
2. Read the tunnel token from `brain/data/tunnel_token.txt` (or `CLOUDFLARE_TUNNEL_TOKEN`) and start `cloudflared tunnel --no-autoupdate run --token ...`.
3. Enforce Esmeh's own per-device password login + HMAC cookie on every page, API, WebSocket, stream, snapshot, and clip/recording (`Range` included).
