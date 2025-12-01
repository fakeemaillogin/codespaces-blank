# API Reference

## Vercel Edge Functions

### POST /api/summarize

Generate an AI summary of a meeting with context.

**Request**:
```json
{
  "meeting": {
    "id": "calendar_event_id",
    "summary": "Q4 Planning Meeting",
    "start": { "dateTime": "2024-12-20T14:00:00Z" },
    "attendees": [
      { "email": "alice@company.com" },
      { "email": "bob@company.com" }
    ],
    "description": "Quarterly planning session"
  },
  "emails": [
    {
      "id": "msg_123",
      "headers": [
        { "name": "Subject", "value": "Q4 Goals" }
      ],
      "snippet": "We need to finalize Q4 goals...",
      "body": "Full email body text..."
    }
  ],
  "tabContent": "Webpage text content (max 5000 chars)..."
}
```

**Response** (200 OK):
```json
{
  "id": "brief_1703084400000",
  "title": "Q4 Planning Meeting",
  "objectives": [
    "Finalize Q4 goals and OKRs",
    "Align engineering and product roadmap",
    "Review budget allocation"
  ],
  "attendees": [
    "alice@company.com",
    "bob@company.com"
  ],
  "context": "Quarterly planning session to set goals for Q4. Key topics include engineering roadmap, product priorities, and budget review.",
  "action_items": [
    "Review attached Q4 goals document",
    "Prepare team roadmap presentation",
    "Confirm budget numbers with finance"
  ],
  "createdAt": "2024-12-20T13:40:00Z"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid meeting data
- `429 Too Many Requests`: Rate limited
- `500 Internal Server Error`: OpenAI API failure

---

### POST /api/profile-sync

Create or update user profile in Supabase.

**Request**:
```json
{
  "email": "user@company.com"
}
```

**Response** (200 OK):
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "user@company.com",
  "subscription_plan": "free",
  "briefs_used": 2,
  "briefs_reset_date": "2024-11-20T00:00:00Z",
  "subscription_active": false,
  "team_id": null,
  "created_at": "2024-12-01T10:30:00Z",
  "updated_at": "2024-12-15T14:20:00Z"
}
```

---

### POST /api/increment-usage

Increment brief usage count for quota tracking.

**Request**:
```json
{
  "userId": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Response** (200 OK):
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "user@company.com",
  "briefs_used": 3,
  "subscription_plan": "free"
}
```

---

### GET /api/checkout

Generate Stripe Checkout session URL.

**Query Parameters**:
- `plan`: "pro" or "team" (required)
- `userId`: User ID from profiles table (required)

**Response** (200 OK):
```json
{
  "url": "https://checkout.stripe.com/pay/cs_live_abc123..."
}
```

**Example**:
```
GET /api/checkout?plan=pro&userId=550e8400-e29b-41d4-a716-446655440000
```

---

### POST /api/webhook-stripe

Receives Stripe webhook events. **Must verify signature**.

**Stripe Event Types Handled**:

#### `checkout.session.completed`
- Triggered when user completes payment
- Updates profile: `subscription_plan`, `briefs_used` = 0, `stripe_customer_id`
- Creates audit log entry

#### `customer.subscription.updated`
- Triggered when subscription is modified
- Updates `subscription_active` status

#### `customer.subscription.deleted`
- Triggered when subscription is canceled
- Downgrades to free plan
- Sets `subscription_active` = false

**Request Headers** (from Stripe):
```
stripe-signature: t=1234567890,v1=abc123...
```

**Response** (200 OK):
```json
{
  "received": true
}
```

---

### POST /api/export-log

Log a brief export to Supabase.

**Request**:
```json
{
  "briefId": "brief_1703084400000",
  "platform": "slack",
  "success": true,
  "userId": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Response** (200 OK):
```json
{
  "logged": true
}
```

---

### POST /api/check-quota

Server-side quota validation.

**Request**:
```json
{
  "userId": "550e8400-e29b-41d4-a716-446655440000",
  "plan": "free"
}
```

**Response** (200 OK):
```json
{
  "allowed": true,
  "used": 2,
  "limit": 5,
  "plan": "free"
}
```

Response fields:
- `allowed`: Boolean - can user generate another brief?
- `used`: Integer - briefs generated this month
- `limit`: Integer - max for plan (-1 for unlimited)
- `plan`: String - current subscription plan

---

## Chrome Extension APIs

### Message Passing

Extensions communicate via `chrome.runtime.sendMessage()`.

#### GET_OAUTH_TOKEN
Get valid Google OAuth token.

**Request**:
```js
chrome.runtime.sendMessage({ type: 'GET_OAUTH_TOKEN' }, (response) => {
  if (response.success) {
    console.log(response.token); // Valid access token
  }
});
```

#### GET_CALENDAR_EVENTS
Fetch upcoming calendar events (next 4 hours).

**Request**:
```js
chrome.runtime.sendMessage({ type: 'GET_CALENDAR_EVENTS' }, (response) => {
  if (response.success) {
    console.log(response.events); // Array of calendar events
  }
});
```

**Response**:
```js
{
  success: true,
  events: [
    {
      id: 'event_123',
      summary: 'Team Standup',
      start: { dateTime: '2024-12-20T09:00:00Z' },
      attendees: [
        { email: 'alice@company.com' },
        { email: 'bob@company.com' }
      ]
    }
  ]
}
```

#### GENERATE_BRIEF
Generate AI brief for a meeting.

**Request**:
```js
chrome.runtime.sendMessage({
  type: 'GENERATE_BRIEF',
  meeting: { /* calendar event */ },
  emails: [ /* Gmail search results */ ],
  tabContent: 'Webpage text...'
}, (response) => {
  if (response.success) {
    console.log(response.brief);
  }
});
```

#### CACHE_BRIEF
Store brief in local cache.

**Request**:
```js
chrome.runtime.sendMessage({
  type: 'CACHE_BRIEF',
  brief: { /* brief object */ }
}, (response) => {
  console.log(response.success);
});
```

#### GET_CACHED_BRIEFS
Retrieve all cached briefs.

**Response**:
```js
{
  success: true,
  briefs: [ /* Array of cached briefs */ ]
}
```

#### EXPORT_BRIEF
Export brief to Slack or Notion.

**Request**:
```js
chrome.runtime.sendMessage({
  type: 'EXPORT_BRIEF',
  brief: { /* brief object */ },
  platform: 'slack', // or 'notion'
  webhookUrl: 'https://hooks.slack.com/services/...'
}, (response) => {
  console.log(response.success);
});
```

---

## Supabase REST API

Using anon key only (no secrets in extension).

### Get User Profile

```
GET https://project.supabase.co/rest/v1/profiles?id=eq.550e8400-e29b-41d4-a716-446655440000
Authorization: Bearer YOUR_ANON_KEY
```

### Get User Briefs

```
GET https://project.supabase.co/rest/v1/briefs?user_id=eq.550e8400-e29b-41d4-a716-446655440000&order=created_at.desc
Authorization: Bearer YOUR_ANON_KEY
```

### Get Team Briefs

```
GET https://project.supabase.co/rest/v1/briefs?team_id=eq.team-uuid&order=created_at.desc
Authorization: Bearer YOUR_ANON_KEY
```

---

## Rate Limiting

**Recommended limits**:
- OpenAI API: Default free tier limits
- Stripe API: 100 requests/second per API key
- Supabase: 50,000 requests/day (free tier)
- Google APIs: Depends on quota, typically 10,000 req/day

**Client-side handling**:
```js
async function callWithRetry(fn, maxRetries = 3) {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      if (error.status === 429 && i < maxRetries - 1) {
        // Rate limited - wait before retry
        await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
      } else {
        throw error;
      }
    }
  }
}
```

---

## Error Codes

| Code | Meaning | Action |
|------|---------|--------|
| 400 | Bad Request | Check request format |
| 401 | Unauthorized | Refresh OAuth token |
| 403 | Forbidden | Check RLS policies or permissions |
| 404 | Not Found | Resource doesn't exist |
| 429 | Too Many Requests | Wait and retry with backoff |
| 500 | Server Error | Retry after 1-5 minutes |
| 503 | Service Unavailable | Try again later |

---

For more info, see [README.md](./README.md) and [DEPLOYMENT.md](./DEPLOYMENT.md).
