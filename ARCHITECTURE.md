# Steam Scraper API - Architecture

## Overview

A production-grade REST API for scraping Steam Store game data using Node.js, Express, Axios, and Cheerio.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           CLIENT APPLICATIONS                                │
│         (Steam Clone Frontend / Mobile App / Data Analytics)                 │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         EXPRESS REST API SERVER                              │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │   /games    │  │   /media    │  │/requirements│  │      /reviews       │ │
│  │  /:appId    │  │  /:appId    │  │  /:appId    │  │      /:appId        │ │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────────────┘ │
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │                    MIDDLEWARE LAYER                                      │ │
│  │  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  │ │
│  │  │  CORS    │  │  Helmet  │  │  Morgan  │  │Rate Limit│  │   Cache  │  │ │
│  │  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └──────────┘  │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         SCRAPER CORE (scraper.js)                            │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │                    DATA SOURCES                                          │ │
│  │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────────────┐  │ │
│  │  │ Steam Store API │  │ Steam Reviews   │  │  Steam Store HTML       │  │ │
│  │  │ /api/appdetails │  │ /appreviews     │  │  (Cheerio parsing)      │  │ │
│  │  │                 │  │                 │  │  - User tags            │  │ │
│  │  │ - Core info     │  │ - Review scores │  │  - Metacritic           │  │ │
│  │  │ - Pricing       │  │ - Review text   │  │  - Steam Deck           │  │ │
│  │  │ - Media         │  │ - Playtime      │  │  - Extra metadata       │  │ │
│  │  │ - Requirements  │  │                 │  │                         │  │ │
│  │  └─────────────────┘  └─────────────────┘  └─────────────────────────┘  │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────────┐ │
│  │                    DATA PROCESSING                                       │ │
│  │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐  │ │
│  │  │  Retry Logic │  │  Rate Limit  │  │   Parser     │  │ Normalizer  │  │ │
│  │  │  Exponential │  │  Protection  │  │   (HTML)     │  │  (JSON)     │  │ │
│  │  │  Backoff     │  │              │  │              │  │             │  │ │
│  │  └──────────────┘  └──────────────┘  └──────────────┘  └─────────────┘  │ │
│  └─────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              STEAM SERVERS                                   │
│                    (store.steampowered.com)                                  │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Component Details

### 1. API Layer (server.js)

**Responsibilities:**
- HTTP request handling
- Route definitions
- Middleware orchestration
- Error handling
- Response formatting

**Routes:**
```
GET /                    # API documentation
GET /health              # Health check
GET /games/:appId        # Full game details
GET /games/:appId/media  # Media only
GET /games/:appId/requirements  # System requirements
GET /games/:appId/reviews       # Reviews
GET /games/search?q=     # Search games
GET /apps                # All apps list
```

### 2. Middleware Stack

| Middleware | Purpose |
|------------|---------|
| `helmet` | Security headers |
| `cors` | Cross-origin requests |
| `morgan` | Request logging |
| `express-rate-limit` | Rate limiting (100 req/5min) |
| `node-cache` | Response caching (1 hour TTL) |

### 3. Scraper Core (scraper.js)

**Key Functions:**

```javascript
// Main scraping function
scrapeGame(appId, options) → GameObject

// Specialized endpoints
getGameMedia(appId) → MediaObject
getGameRequirements(appId) → RequirementsObject
getGameReviewsDetailed(appId) → ReviewsObject
searchGames(query) → SearchResults[]
```

**Data Flow:**
1. Initialize session (get cookies)
2. Call Steam Store API for core data
3. Call Steam Reviews API for review data
4. Fetch HTML page for additional metadata
5. Parse and normalize all data
6. Return unified response

### 4. Data Sources

#### Steam Store API (`/api/appdetails`)
**Rate Limit:** ~200 requests per 5 minutes

**Data Provided:**
- Basic info (name, type, description)
- Media (screenshots, videos, images)
- Pricing (when available)
- Metadata (developers, publishers, genres, categories)
- System requirements
- Release date, languages, age rating

#### Steam Reviews API (`/appreviews/{appid}`)
**Rate Limit:** Not strictly enforced

**Data Provided:**
- Review summary (score, description)
- Total positive/negative counts
- Individual reviews with playtime data

#### Steam Store HTML
**Parsing:** Cheerio

**Data Extracted:**
- User-defined tags (not in API)
- Metacritic scores
- Steam Deck compatibility

## Data Normalization

### System Requirements Parsing

Raw HTML:
```html
<strong>Minimum:</strong><br>
<ul class="bb_ul">
  <li><strong>OS:</strong> Windows® 10</li>
  <li><strong>Processor:</strong> Intel® Core™ i5</li>
  <li><strong>Memory:</strong> 8 GB RAM</li>
</ul>
```

Parsed Output:
```json
{
  "os": "Windows® 10",
  "processor": "Intel® Core™ i5",
  "memory": "8 GB RAM",
  "graphics": null,
  "storage": null,
  "directx": null
}
```

### Language Parsing

Raw string:
```
English<strong>*</strong>, French, German<strong>*</strong>
```

Parsed output:
```json
[
  { "name": "English", "full_audio": true },
  { "name": "French", "full_audio": false },
  { "name": "German", "full_audio": true }
]
```

## Error Handling Strategy

### Error Types

| Error | Status Code | Handling |
|-------|-------------|----------|
| Game not found | 404 | Return structured error |
| Invalid app ID | 400 | Validation error |
| Age-restricted | 403 | Return partial data |
| Rate limited | 429/503 | Retry with backoff |
| Network error | 500 | Retry up to 3 times |

### Retry Logic

```javascript
// Exponential backoff
Attempt 1: Immediate
Attempt 2: After 1 second
Attempt 3: After 2 seconds
Attempt 4: After 4 seconds
```

## Caching Strategy

### Cache Keys
```
game:{appId}
media:{appId}
requirements:{appId}
reviews:{appId}
all_apps
```

### TTL (Time To Live)
- Game data: 1 hour
- App list: 24 hours
- Reviews: 1 hour

### Cache Headers
```json
{
  "cached": true,
  "cached_at": "2026-02-06T10:00:00.000Z"
}
```

## Rate Limiting

### Tiers

| Endpoint | Limit | Window |
|----------|-------|--------|
| General | 100 req | 5 minutes |
| Search | 30 req | 5 minutes |

### Steam API Limits
- Store API: ~200 req/5min
- Reviews API: Not strictly limited
- HTML pages: ~200 req/5min

Our limits are conservative to avoid blocks.

## Security Considerations

### Headers
- `helmet()` for security headers
- CORS enabled for frontend access
- No sensitive data in responses

### Input Validation
- App ID must be numeric
- Query strings sanitized
- Search query minimum length (2 chars)

### Output Sanitization
- No PII in responses
- HTML descriptions preserved (for frontend rendering)
- URLs validated

## Performance Optimizations

1. **Connection Pooling**: Axios keeps connections alive
2. **Session Cookies**: Reused across requests
3. **Response Caching**: Reduces API calls
4. **Parallel Requests**: API calls where possible
5. **Selective Parsing**: Only extract needed HTML data

## Monitoring

### Logs (Morgan)
```
:method :url :status :response-time ms
```

### Health Check
```
GET /health → { status: "ok", timestamp: "..." }
```

## Deployment

### Requirements
- Node.js >= 16.0.0
- 512MB RAM minimum
- Outbound HTTPS access

### Environment Variables
```bash
PORT=3000
NODE_ENV=production
```

### Docker (optional)
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["npm", "start"]
```

## Known Limitations

1. **Pricing**: May be region-locked or unavailable
2. **Age-gated games**: May return incomplete data
3. **Steam Deck**: Data not always available
4. **Metacritic**: Not present for all games
5. **DLC details**: Only app IDs, not full details
6. **User tags**: HTML-only, may be less reliable

## Future Enhancements

- [ ] TypeScript support
- [ ] GraphQL endpoint
- [ ] Webhook notifications
- [ ] Bulk/batch endpoints
- [ ] More data sources (SteamSpy, SteamDB)
- [ ] Redis caching
- [ ] Metrics (Prometheus)
