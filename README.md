# Steam Scraper API

A production-grade REST API for scraping Steam Store game data. Built with Node.js, Express, Axios, and Cheerio.

## ⚠️ Disclaimer

**This API is for educational purposes only.** All data is sourced from publicly available Steam Store endpoints. No private APIs, authentication bypassing, or account scraping is used. Please respect Steam's terms of service and rate limits.

## Features

- **Complete Game Data**: Extracts all available game information
- **Multiple Endpoints**: Dedicated endpoints for different data types
- **Rate Limiting**: Built-in protection to comply with Steam's limits
- **Caching**: 1-hour response caching to reduce API calls
- **Error Handling**: Comprehensive error handling for edge cases
- **TypeScript-Ready**: Clean JSON responses, frontend-ready

## Data Extracted

### Core Info
- App ID, name, type, short/full description
- Header image, screenshots, trailer videos
- Background images, capsule images

### Pricing & Monetization
- Current price, original price, discount percentage
- Currency, free-to-play flag
- DLC list

### Metadata
- Developers, publishers
- Genres, categories, user tags
- Release date, supported languages
- Age ratings (ESRB, PEGI, etc.)

### System Requirements
- Minimum & recommended specs
- OS, CPU, RAM, GPU, Storage, DirectX
- PC, Mac, Linux support

### Community & Reviews
- Review summary, score percentage
- Total positive/negative reviews
- Recommendations count, achievements
- Metacritic score (when available)

### Platform Support
- Steam Deck compatibility
- Controller support
- Platform availability (Windows/Mac/Linux)

## Installation

```bash
# Clone or download the project
cd steam-scraper

# Install dependencies
npm install

# Start the server
npm start

# Or for development with auto-reload
npm run dev
```

## API Endpoints

### Base URL
```
http://localhost:3000
```

### Endpoints

#### GET /games/:appId
Get full game details.

```bash
curl http://localhost:3000/games/730
```

Query parameters:
- `cc` - Country code (default: US)
- `l` - Language (default: en)

#### GET /games/:appId/media
Get game media (screenshots, videos, images).

```bash
curl http://localhost:3000/games/730/media
```

#### GET /games/:appId/requirements
Get system requirements.

```bash
curl http://localhost:3000/games/730/requirements
```

#### GET /games/:appId/reviews
Get game reviews.

```bash
curl http://localhost:3000/games/730/reviews
```

Query parameters:
- `language` - Filter by language (default: all)
- `filter` - all, recent, updated, all_time (default: all)
- `purchase_type` - all, steam, non_steam_purchase (default: all)
- `num_per_page` - Number of reviews (max: 100, default: 20)
- `cursor` - Pagination cursor

#### GET /games/search?q=:query
Search games by name.

```bash
curl "http://localhost:3000/games/search?q=counter+strike"
```

Query parameters:
- `q` - Search query (required, min 2 chars)
- `count` - Number of results (max: 50, default: 10)

#### GET /apps
Get all apps list (for indexing).

```bash
curl http://localhost:3000/apps
```

#### GET /health
Health check endpoint.

```bash
curl http://localhost:3000/health
```

## Rate Limits

- **General**: 100 requests per 5 minutes per IP
- **Search**: 30 requests per 5 minutes per IP

Steam's API allows ~200 requests per 5 minutes. We stay well below this limit.

## Response Format

### Game Details Response

```json
{
  "appid": 730,
  "name": "Counter-Strike 2",
  "type": "game",
  "short_description": "For over two decades, Counter-Strike has offered...",
  "detailed_description": "...",
  "header_image": "https://shared.akamai.steamstatic.com/...",
  "screenshots": [
    {
      "id": 0,
      "path_thumbnail": "...",
      "path_full": "..."
    }
  ],
  "movies": [
    {
      "id": 256972298,
      "name": "Launch Trailer",
      "thumbnail": "...",
      "webm": { "480": "...", "max": "..." },
      "mp4": { "480": "...", "max": "..." }
    }
  ],
  "is_free": true,
  "pricing": null,
  "developers": ["Valve"],
  "publishers": ["Valve"],
  "genres": [
    { "id": "1", "name": "Action" },
    { "id": "37", "name": "Free To Play" }
  ],
  "categories": [
    { "id": 1, "name": "Multi-player" },
    { "id": 29, "name": "Steam Trading Cards" }
  ],
  "tags": ["FPS", "Shooter", "Multiplayer", "Competitive", "Action"],
  "release_date": {
    "coming_soon": false,
    "date": "Aug 21, 2012"
  },
  "supported_languages": [
    { "name": "English", "full_audio": true },
    { "name": "French", "full_audio": false }
  ],
  "system_requirements": {
    "pc": {
      "minimum": {
        "os": "Windows® 10",
        "processor": "4 hardware CPU threads...",
        "memory": "8 GB RAM",
        "graphics": "Video card must be...",
        "storage": "85 GB available space"
      },
      "recommended": null
    },
    "mac": { ... },
    "linux": { ... }
  },
  "reviews": {
    "review_score": 8,
    "review_score_description": "Very Positive",
    "total_positive": 8082296,
    "total_negative": 1280223,
    "total_reviews": 9362519
  },
  "recommendations": 1864097,
  "achievements": {
    "total": 0,
    "highlighted": []
  },
  "controller_support": null,
  "steam_deck": null,
  "platforms": {
    "windows": true,
    "mac": false,
    "linux": false
  }
}
```

## Error Responses

### 404 - Game Not Found
```json
{
  "error": "Game not found",
  "message": "No game found with app ID: 999999999",
  "appid": 999999999
}
```

### 400 - Invalid Request
```json
{
  "error": "Invalid app ID",
  "message": "App ID must be a valid number"
}
```

### 429 - Rate Limited
```json
{
  "error": "Too many requests, please try again later.",
  "retry_after": "5 minutes"
}
```

### 403 - Age Restricted
```json
{
  "error": "Age-restricted content",
  "message": "This game requires age verification",
  "appid": 271590
}
```

## Architecture

```
steam-scraper/
├── src/
│   ├── scraper.js      # Core scraping logic
│   └── server.js       # Express API server
├── tests/
│   └── test-scraper.js # Test suite
├── package.json
└── README.md
```

### Data Sources

1. **Steam Store API** (`/api/appdetails`)
   - Core game data, pricing, requirements
   - Rate limit: ~200 req/5min

2. **Steam Reviews API** (`/appreviews`)
   - Review summaries and individual reviews
   - No strict rate limit

3. **Steam Store HTML**
   - User tags, Metacritic scores
   - Steam Deck compatibility

4. **Steam Search** (`/search/results`)
   - Game search functionality

## Known Limitations

1. **Pricing**: May not be available for all regions or free-to-play games
2. **Age-Gated Games**: Some adult-rated games may return incomplete data
3. **Region-Locked Content**: Some games may be unavailable in certain regions
4. **Steam Deck Data**: Limited availability, often not present in page
5. **Metacritic Scores**: Not available for all games
6. **DLC Details**: Only app IDs are returned; full details require separate calls
7. **User Tags**: Only available via HTML scraping, may be less reliable
8. **Rate Limits**: Steam may temporarily block excessive requests

## Testing

```bash
# Run the test suite
npm run test:scraper
```

Tests are run against real Steam pages:
- Counter-Strike 2 (730)
- Dota 2 (570)
- GTA V (271590)
- Elden Ring (1245620)

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | 3000 |
| `NODE_ENV` | Environment | production |

## Author

Basirul Akhlak Borno  
GitHub: [basirulakhlakborno](https://github.com/basirulakhlakborno)

## License

MIT

## Contributing

This is an educational project. Contributions are welcome but please ensure all data sources remain public and legal.

## Acknowledgments

- Steam Store API documentation by the community
- SteamDB for reference implementations
- Valve for providing public endpoints
