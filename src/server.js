/**
 * Steam Scraper REST API Server
 * 
 * DISCLAIMER: This API is for educational purposes only.
 * It provides access to publicly available Steam Store data.
 * 
 * Rate limits are enforced to comply with Steam's terms.
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const NodeCache = require('node-cache');

const scraper = require('./scraper');

const app = express();
const PORT = process.env.PORT || 3000;

// Cache configuration (TTL: 1 hour)
const cache = new NodeCache({ stdTTL: 3600, checkperiod: 600 });

// Security middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('combined'));

// Rate limiting - Steam allows ~200 requests per 5 minutes
// We'll be more conservative: 100 requests per 5 minutes per IP
const limiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: {
    error: 'Too many requests, please try again later.',
    retry_after: '5 minutes',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Stricter rate limit for search (more expensive operation)
const searchLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: {
    error: 'Too many search requests, please try again later.',
    retry_after: '5 minutes',
  },
});

app.use(limiter);

// Cache middleware
const cacheMiddleware = (keyPrefix) => (req, res, next) => {
  const key = `${keyPrefix}:${req.params.appId || req.query.q || ''}`;
  const cached = cache.get(key);
  
  if (cached) {
    return res.json({
      ...cached,
      cached: true,
      cached_at: cache.getTtl(key),
    });
  }
  
  res.locals.cacheKey = key;
  next();
};

// Error handler middleware
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// API Documentation
app.get('/', (req, res) => {
  res.json({
    name: 'Steam Scraper API',
    version: '1.0.0',
    disclaimer: 'This API is for educational purposes only. All data is sourced from publicly available Steam Store endpoints.',
    rate_limits: {
      general: '100 requests per 5 minutes',
      search: '30 requests per 5 minutes',
    },
    caching: 'Responses are cached for 1 hour',
    endpoints: {
      'GET /games/:appId': 'Get full game details',
      'GET /games/:appId/media': 'Get game media (images, videos)',
      'GET /games/:appId/requirements': 'Get system requirements',
      'GET /games/:appId/reviews': 'Get game reviews',
      'GET /games/search?q=:query': 'Search games by name',
    },
    examples: {
      game_details: '/games/730',
      media: '/games/730/media',
      requirements: '/games/730/requirements',
      reviews: '/games/730/reviews',
      search: '/games/search?q=counter+strike',
    },
  });
});

/**
 * GET /games/search
 * Search games by name
 */
app.get('/games/search', searchLimiter, asyncHandler(async (req, res) => {
  const { q, count = 10 } = req.query;
  
  if (!q || q.trim().length < 2) {
    return res.status(400).json({
      error: 'Invalid search query',
      message: 'Search query must be at least 2 characters',
    });
  }
  
  const options = {
    count: Math.min(parseInt(count, 10) || 10, 50),
  };
  
  try {
    const results = await scraper.searchGames(q, options);
    
    res.json({
      query: q,
      count: results.length,
      results,
    });
  } catch (error) {
    throw error;
  }
}));

/**
 * GET /games/:appId
 * Get full game details
 */
app.get('/games/:appId', cacheMiddleware('game'), asyncHandler(async (req, res) => {
  const { appId } = req.params;
  const { cc = 'US', l = 'en' } = req.query;
  
  // Validate appId
  if (!appId || isNaN(parseInt(appId, 10))) {
    return res.status(400).json({
      error: 'Invalid app ID',
      message: 'App ID must be a valid number',
    });
  }
  
  const options = {
    countryCode: cc,
    language: l,
  };
  
  try {
    const gameData = await scraper.scrapeGame(appId, options);
    
    // Cache the response
    cache.set(res.locals.cacheKey, gameData);
    
    res.json(gameData);
  } catch (error) {
    if (error.statusCode === 404) {
      return res.status(404).json({
        error: 'Game not found',
        message: `No game found with app ID: ${appId}`,
        appid: parseInt(appId, 10),
      });
    }
    
    // Check for age-gated content
    if (error.message && error.message.includes('age')) {
      return res.status(403).json({
        error: 'Age-restricted content',
        message: 'This game requires age verification',
        appid: parseInt(appId, 10),
      });
    }
    
    throw error;
  }
}));

/**
 * GET /games/:appId/media
 * Get game media (screenshots, videos, images)
 */
app.get('/games/:appId/media', cacheMiddleware('media'), asyncHandler(async (req, res) => {
  const { appId } = req.params;
  const { cc = 'US', l = 'en' } = req.query;
  
  if (!appId || isNaN(parseInt(appId, 10))) {
    return res.status(400).json({
      error: 'Invalid app ID',
      message: 'App ID must be a valid number',
    });
  }
  
  const options = {
    countryCode: cc,
    language: l,
  };
  
  try {
    const mediaData = await scraper.getGameMedia(appId, options);
    
    cache.set(res.locals.cacheKey, mediaData);
    
    res.json(mediaData);
  } catch (error) {
    if (error.statusCode === 404) {
      return res.status(404).json({
        error: 'Game not found',
        message: `No game found with app ID: ${appId}`,
        appid: parseInt(appId, 10),
      });
    }
    throw error;
  }
}));

/**
 * GET /games/:appId/requirements
 * Get system requirements
 */
app.get('/games/:appId/requirements', cacheMiddleware('requirements'), asyncHandler(async (req, res) => {
  const { appId } = req.params;
  const { cc = 'US', l = 'en' } = req.query;
  
  if (!appId || isNaN(parseInt(appId, 10))) {
    return res.status(400).json({
      error: 'Invalid app ID',
      message: 'App ID must be a valid number',
    });
  }
  
  const options = {
    countryCode: cc,
    language: l,
  };
  
  try {
    const requirementsData = await scraper.getGameRequirements(appId, options);
    
    cache.set(res.locals.cacheKey, requirementsData);
    
    res.json(requirementsData);
  } catch (error) {
    if (error.statusCode === 404) {
      return res.status(404).json({
        error: 'Game not found',
        message: `No game found with app ID: ${appId}`,
        appid: parseInt(appId, 10),
      });
    }
    throw error;
  }
}));

/**
 * GET /games/:appId/reviews
 * Get game reviews
 */
app.get('/games/:appId/reviews', cacheMiddleware('reviews'), asyncHandler(async (req, res) => {
  const { appId } = req.params;
  const { 
    language = 'all',
    filter = 'all',
    purchase_type = 'all',
    num_per_page = 20,
    cursor = '*',
  } = req.query;
  
  if (!appId || isNaN(parseInt(appId, 10))) {
    return res.status(400).json({
      error: 'Invalid app ID',
      message: 'App ID must be a valid number',
    });
  }
  
  const options = {
    language,
    filter,
    purchaseType: purchase_type,
    numPerPage: Math.min(parseInt(num_per_page, 10) || 20, 100),
    cursor,
  };
  
  try {
    const reviewsData = await scraper.getGameReviewsDetailed(appId, options);
    
    if (!reviewsData.success) {
      return res.status(404).json({
        error: 'Reviews not available',
        message: `No reviews found for app ID: ${appId}`,
        appid: parseInt(appId, 10),
      });
    }
    
    cache.set(res.locals.cacheKey, reviewsData);
    
    res.json(reviewsData);
  } catch (error) {
    throw error;
  }
}));

/**
 * GET /apps
 * Get all apps list (for indexing)
 */
app.get('/apps', asyncHandler(async (req, res) => {
  const cached = cache.get('all_apps');
  
  if (cached) {
    return res.json({
      count: cached.length,
      apps: cached.slice(0, 100), // Limit response size
      total: cached.length,
      note: 'Showing first 100 apps. Use pagination for more.',
      cached: true,
    });
  }
  
  try {
    const apps = await scraper.getAllApps();
    
    cache.set('all_apps', apps, 86400); // Cache for 24 hours
    
    res.json({
      count: apps.length,
      apps: apps.slice(0, 100),
      total: apps.length,
      note: 'Showing first 100 apps. Use pagination for more.',
    });
  } catch (error) {
    throw error;
  }
}));

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    message: 'The requested endpoint does not exist',
    available_endpoints: [
      'GET /',
      'GET /health',
      'GET /games/:appId',
      'GET /games/:appId/media',
      'GET /games/:appId/requirements',
      'GET /games/:appId/reviews',
      'GET /games/search?q=:query',
      'GET /apps',
    ],
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  
  // Check for rate limit from Steam
  if (err.response?.status === 429) {
    return res.status(503).json({
      error: 'Service temporarily unavailable',
      message: 'Steam rate limit reached. Please try again later.',
      retry_after: '5 minutes',
    });
  }
  
  res.status(err.status || 500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong',
  });
});

// Initialize session and start server
async function startServer() {
  console.log('Initializing Steam session...');
  await scraper.initSession();
  console.log('Session initialized');
  
  app.listen(PORT, () => {
    console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║           Steam Scraper API Server                         ║
║                                                            ║
║   DISCLAIMER: Educational use only                         ║
║   All data sourced from public Steam Store endpoints       ║
║                                                            ║
║   Server running on port ${PORT}                            ║
║   Documentation: http://localhost:${PORT}/                   ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
    `);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

module.exports = app;
