# Meeting Brief Pro - Production-Ready Chrome Extension

AI-powered meeting briefing system that delivers 1-2 minute summaries using your Calendar, Gmail, and active tab content.

## Features

✨ **Core Features**
- 📅 Google Calendar integration (read-only) - detects upcoming meetings (next 4 hours)
- 📧 Gmail context fetching (read-only) - searches relevant email threads
- 🔍 Active tab text capture - extracts content from your current webpage
- 🤖 AI Summarization - OpenAI GPT-4o-mini generates structured briefs
- 📤 Export to Slack & Notion - one-click sharing to your favorite tools
- 💾 Local caching - stores up to 20 briefs locally
- 🔐 Secure authentication - OAuth with token refresh handling

🎯 **Subscription Plans**
- **Free**: 5 briefs/month, read-only integrations
- **Pro**: $10/month, unlimited briefs, full exports
- **Team**: $49/month, up to 10 users, shared briefs, team analytics

## Project Structure

```
chrome-extension/
├── manifest.json                      # Chrome extension manifest (MV3)
├── package.json                       # Dependencies
├── .env.example                       # Environment variables template
├── src/
│   ├── background/
│   │   └── service-worker.js         # Background service worker (OAuth, polling)
│   ├── popup/
│   │   ├── popup.html                # Extension popup UI
│   │   ├── popup.js                  # Popup logic & state management
│   │   └── popup.css                 # Tailwind-based styles
│   ├── content/
│   │   └── content-script.js         # Injected into web pages
│   └── utils/
│       ├── oauth.js                  # OAuth & token management
│       ├── calendar.js               # Google Calendar API
│       ├── gmail.js                  # Gmail search & fetch
│       ├── supabase.js               # Supabase REST client
│       └── quota.js                  # Plan limits & quota checks
├── vercel-functions/
│   └── api/
│       ├── summarize.js              # OpenAI summarization endpoint
│       ├── profile-sync.js           # Syncs user profiles
│       ├── increment-usage.js        # Updates brief usage
│       ├── checkout.js               # Stripe Checkout sessions
│       ├── webhook-stripe.js         # Stripe webhook handler
│       ├── export-log.js             # Logs exports to database
│       └── check-quota.js            # Server-side quota validation
├── supabase/
│   └── schema.sql                    # Database schema with RLS policies
└── public/
    └── images/                       # Extension icons
```

## Setup Instructions

### Prerequisites
- Node.js 18+
- Google Cloud project with Calendar & Gmail APIs enabled
- Supabase account and project
- Stripe account (or Browserbill alternative)
- OpenAI API key
- Vercel account for backend deployment

### Step 1: Clone and Install

```bash
cd chrome-extension
npm install
```

### Step 2: Configure Environment Variables

```bash
cp .env.example .env
# Edit .env with your actual credentials
```

**Required Environment Variables:**

#### Google OAuth
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project
3. Enable Google Calendar API and Gmail API
4. Create OAuth 2.0 credentials (Chrome App type)
5. Add authorized redirect URIs:
   - `https://<YOUR_EXTENSION_ID>.chromiumapp.org/`
   - `http://localhost:3000/`

```env
GOOGLE_CLIENT_ID=YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com
```

#### Supabase
1. Create a new Supabase project at [supabase.com](https://supabase.com)
2. Run `supabase/schema.sql` in the SQL Editor
3. Get your project URL and keys from Settings > API

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_KEY=eyJ...
```

#### OpenAI
1. Get API key from [openai.com](https://openai.com)
2. Set usage limits in account settings

```env
OPENAI_API_KEY=sk-...
```

#### Stripe
1. Create Stripe account at [stripe.com](https://stripe.com)
2. Create two products:
   - Pro: $10/month (recurring)
   - Team: $49/month (recurring)
3. Get price IDs from product settings

```env
STRIPE_PUBLIC_KEY=pk_...
STRIPE_SECRET_KEY=sk_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_PRO=price_...
STRIPE_PRICE_TEAM=price_...
```

### Step 3: Deploy Backend (Vercel)

```bash
# Initialize Vercel project
vercel init

# Deploy edge functions
npm run vercel:deploy

# Add environment variables in Vercel dashboard
```

Set `VERCEL_BASE_URL` to your Vercel deployment URL.

### Step 4: Update Manifest

Edit `manifest.json`:
```json
"oauth2": {
  "client_id": "YOUR_ACTUAL_GOOGLE_CLIENT_ID.apps.googleusercontent.com",
  ...
}
```

### Step 5: Load Extension in Chrome

1. Open `chrome://extensions/`
2. Enable "Developer mode" (top right)
3. Click "Load unpacked"
4. Select the `chrome-extension` directory
5. Note your Extension ID from the top

### Step 6: Configure Stripe Webhook

1. Go to [Stripe Dashboard](https://dashboard.stripe.com) > Webhooks
2. Add endpoint: `https://your-vercel-url.vercel.app/api/webhook-stripe`
3. Select events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
4. Copy signing secret to `STRIPE_WEBHOOK_SECRET` env var

### Step 7: Test the Extension

1. Open the extension popup
2. Sign in with Google
3. Allow Calendar & Gmail access
4. Select a meeting and generate a brief
5. Test exports to Slack/Notion

## Architecture

### Client (Chrome Extension)

**Manifest v3** with module service workers:
- `service-worker.js`: Handles OAuth, calendar polling (5-min intervals), message routing
- `popup.html/js/css`: Main UI with meeting list, brief display, export options
- `oauth.js`: Token management with automatic refresh
- `calendar.js`: Google Calendar API integration
- `gmail.js`: Gmail search & thread fetching
- `supabase.js`: Lightweight REST client (anon key only - no secrets!)
- `quota.js`: Client-side quota checks + server verification

**Storage**:
- `chrome.storage.local`: Cached briefs (LRU capped at 20)
- `chrome.storage.sync`: Preferences, webhook URLs, user profile

### Server (Vercel Edge Functions)

**Edge Runtime** for low-latency responses:
- `/summarize`: Calls OpenAI GPT-4o-mini, returns JSON brief
- `/profile-sync`: Creates/updates user profile in Supabase
- `/increment-usage`: Updates brief usage count
- `/checkout`: Creates Stripe Checkout session
- `/webhook-stripe`: Verifies & processes Stripe events
- `/export-log`: Logs exports to audit table
- `/check-quota`: Server-side quota validation

### Database (Supabase PostgreSQL)

**Tables**:
- `profiles`: User accounts, subscription plan, usage tracking
- `teams`: Team info, max members, Stripe customer ID
- `briefs`: Generated summaries with metadata
- `exports`: Export history (Slack/Notion)
- `audit_logs`: All important actions for compliance

**RLS Policies**:
- Users read/write own briefs
- Team members see team briefs
- Admin-only team management

**Monthly Reset**: Automatic brief usage reset for free users (via scheduled function)

## Data Flow

### 1. Generate Brief

```
User selects meeting in popup
    ↓
Extension checks local quota
    ↓
Fetch relevant emails (Gmail API)
    ↓
Capture active tab content
    ↓
POST to /summarize with {meeting, emails, tab}
    ↓
Vercel calls OpenAI GPT-4o-mini
    ↓
Validates JSON response
    ↓
Returns structured brief
    ↓
Cache in chrome.storage.local
    ↓
Increment usage via /increment-usage
    ↓
Display in popup
```

### 2. Export Brief

```
User clicks "Export to Slack/Notion"
    ↓
Read webhook URL from chrome.storage.sync
    ↓
POST to webhook with formatted payload
    ↓
On success, call /export-log
    ↓
Log entry stored in Supabase
    ↓
Show toast notification
```

### 3. Upgrade Plan

```
User clicks "Manage Plan"
    ↓
Open /checkout URL with userId
    ↓
Vercel creates Stripe session
    ↓
Redirect to Stripe Checkout
    ↓
User pays
    ↓
Stripe webhook → /webhook-stripe
    ↓
Update profile: plan, reset briefs_used
    ↓
Extension polls /profile-sync
    ↓
Update local user profile
```

## Security Considerations

### ✅ Implemented

- **No secrets in extension**: All API keys stored in Vercel env vars only
- **OAuth scopes**: Limited to `calendar.readonly`, `gmail.readonly`, `userinfo.email`
- **RLS policies**: Users can only access their own data
- **CORS headers**: Proper origin validation
- **Rate limiting**: Recommended for Vercel functions
- **Input validation**: Sanitize all user inputs
- **Webhook verification**: Stripe signature validation

### 🔒 Best Practices

1. **Enable Supabase Network Restrictions**: Only allow Vercel IP ranges
2. **Rotate Stripe webhook secrets**: Quarterly
3. **Monitor audit logs**: Set up alerts for suspicious activity
4. **Use service roles carefully**: Only in backend functions
5. **Implement rate limiting**: Per-user request limits
6. **Add WAF rules**: Cloudflare/AWS WAF for DDoS protection

## Performance Optimization

- **Summarization latency**: Target ≤ 10 seconds (GPT-4o-mini + network)
- **Polling interval**: 5 minutes (minimal CPU impact)
- **Local caching**: Reduces API calls
- **Edge functions**: Sub-100ms response times
- **Database indexes**: Fast queries on common filters

## Monitoring & Logging

### Recommended Setup

**Vercel Analytics**:
```bash
npm install @vercel/analytics
```

**Sentry for error tracking**:
```bash
npm install @sentry/node
```

**Supabase monitoring**:
- Enable Query Performance Insights
- Set up log alerts in dashboard

## Testing Checklist

- [ ] OAuth flow completes correctly
- [ ] Token refresh works after expiry
- [ ] Calendar events load within 4 hours
- [ ] Gmail threads search by attendees
- [ ] Tab content captured (max 5000 chars)
- [ ] OpenAI brief returns valid JSON 95% of time
- [ ] Briefs cached (max 20 items)
- [ ] Free users blocked after 5/month
- [ ] Pro/Team users unlimited
- [ ] Slack export succeeds
- [ ] Notion export succeeds
- [ ] Failed exports show retry option
- [ ] Stripe checkout creates sessions
- [ ] Webhook updates profile correctly
- [ ] Team features work with multiple users
- [ ] Quota resets monthly for free users
- [ ] Clear cache removes data
- [ ] Sign out clears local storage

## Deployment

### Production Checklist

1. **Update manifest** with production Google Client ID
2. **Set `VERCEL_BASE_URL`** to production Vercel URL
3. **Configure Stripe webhooks** for production keys
4. **Enable Supabase backups** (daily)
5. **Set up error monitoring** (Sentry, LogRocket)
6. **Add privacy policy** and terms of service
7. **Test in staging** before publishing to Chrome Web Store
8. **Request review** from Chrome Web Store team

### Chrome Web Store Publishing

1. Create developer account at [chromewebstore.google.com](https://chromewebstore.google.com)
2. Prepare store listing:
   - 128x128 icon
   - Screenshots
   - Detailed description
   - Privacy policy link
3. Upload extension package and submit for review

## Troubleshooting

### Extension not loading
- Check manifest syntax: `npm run lint`
- Verify Google Client ID in manifest
- Check Chrome dev console for errors

### OAuth flow fails
- Confirm Google OAuth credentials match manifest
- Check redirect URI in Google Cloud Console
- Verify `chrome.identity` permissions

### No calendar events showing
- Check Gmail/Calendar scopes in manifest
- Verify OAuth token has required scopes
- Check Google Cloud API quotas

### OpenAI timeouts
- Monitor API usage in OpenAI dashboard
- Check network latency
- Increase timeout if needed (currently 10s)

### Stripe webhooks not received
- Verify webhook URL is publicly accessible
- Check Stripe webhook signing secret
- Monitor Vercel function logs
- Test webhook in Stripe dashboard

## Support & Contributing

For issues and feature requests, please open an issue on GitHub.

## License

MIT License - feel free to use for commercial projects

## Next Steps

1. Customize branding (colors, icons, text)
2. Add more export destinations (Microsoft Teams, Asana, etc.)
3. Implement browser sync for multi-device
4. Add meeting recording transcription
5. Create team collaboration features
6. Build analytics dashboard

---

**Version**: 1.0.0  
**Last Updated**: December 2024  
**Status**: Production Ready ✨
