/**
 * Steam Game Scraper
 * 
 * DISCLAIMER: This scraper is for educational purposes only.
 * It uses publicly available Steam Store API endpoints and HTML parsing.
 * No private APIs or authentication bypassing is used.
 * 
 * Rate limits: Steam Store API ~200 requests per 5 minutes
 */

const axios = require('axios');
const cheerio = require('cheerio');

// Steam API endpoints
const STEAM_STORE_API = 'https://store.steampowered.com/api/appdetails';
const STEAM_REVIEWS_API = 'https://store.steampowered.com/appreviews';
const STEAM_SEARCH_URL = 'https://store.steampowered.com/search/results';
const STEAM_APP_URL = 'https://store.steampowered.com/app';
const STEAM_APP_LIST_API = 'https://api.steampowered.com/ISteamApps/GetAppList/v2/';

// Browser-like headers to avoid blocking
const DEFAULT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Connection': 'keep-alive',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Cache-Control': 'max-age=0',
};

// Create axios instance with defaults
const client = axios.create({
  timeout: 30000,
  headers: DEFAULT_HEADERS,
  maxRedirects: 5,
});

// Cookie jar simulation
let cookies = {};

/**
 * Initialize session with cookies from Steam store
 */
async function initSession() {
  try {
    const response = await client.get('https://store.steampowered.com/', {
      headers: DEFAULT_HEADERS,
    });
    
    // Extract cookies from response
    const setCookie = response.headers['set-cookie'];
    if (setCookie) {
      setCookie.forEach(cookie => {
        const [nameValue] = cookie.split(';');
        const [name, value] = nameValue.split('=');
        cookies[name.trim()] = value;
      });
    }
    
    // Update client with cookies
    const cookieString = Object.entries(cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
    
    client.defaults.headers['Cookie'] = cookieString;
    
    return true;
  } catch (error) {
    console.error('Failed to initialize session:', error.message);
    return false;
  }
}

/**
 * Retry wrapper with exponential backoff
 */
async function withRetry(fn, maxRetries = 3, delay = 1000) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === maxRetries) throw error;
      
      // Don't retry on 404
      if (error.response?.status === 404) throw error;
      
      // Wait before retry with exponential backoff
      const waitTime = delay * Math.pow(2, attempt - 1);
      console.log(`Retry attempt ${attempt}/${maxRetries} after ${waitTime}ms`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }
}

/**
 * Parse system requirements from HTML string
 */
function parseSystemRequirements(htmlReq) {
  if (!htmlReq || htmlReq === '[]') return null;
  
  const $ = cheerio.load(htmlReq);
  const requirements = {};
  
  // Extract OS
  const osMatch = htmlReq.match(/OS:\s*([^<]+)/i);
  if (osMatch) requirements.os = osMatch[1].trim();
  
  // Extract Processor
  const cpuMatch = htmlReq.match(/Processor:\s*([^<]+)/i);
  if (cpuMatch) requirements.processor = cpuMatch[1].trim();
  
  // Extract Memory
  const ramMatch = htmlReq.match(/Memory:\s*([^<]+)/i);
  if (ramMatch) requirements.memory = ramMatch[1].trim();
  
  // Extract Graphics
  const gpuMatch = htmlReq.match(/Graphics:\s*([^<]+)/i);
  if (gpuMatch) requirements.graphics = gpuMatch[1].trim();
  
  // Extract DirectX
  const dxMatch = htmlReq.match(/DirectX:\s*([^<]+)/i);
  if (dxMatch) requirements.directx = dxMatch[1].trim();
  
  // Extract Storage
  const storageMatch = htmlReq.match(/Storage:\s*([^<]+)/i) || htmlReq.match(/Hard Drive:\s*([^<]+)/i);
  if (storageMatch) requirements.storage = storageMatch[1].trim();
  
  // Extract Sound Card
  const soundMatch = htmlReq.match(/Sound Card:\s*([^<]+)/i);
  if (soundMatch) requirements.sound = soundMatch[1].trim();
  
  // Extract Additional Notes
  const notesMatch = htmlReq.match(/Additional Notes:\s*([^<]+)/i);
  if (notesMatch) requirements.additional_notes = notesMatch[1].trim();
  
  return requirements;
}

/**
 * Extract user tags from HTML
 */
function extractUserTags(html) {
  const $ = cheerio.load(html);
  const tags = [];
  
  $('.app_tag').each((i, elem) => {
    const tag = $(elem).text().trim();
    if (tag && tag !== '+') {
      tags.push(tag);
    }
  });
  
  return tags;
}

/**
 * Extract Metacritic score from HTML
 */
function extractMetacritic(html) {
  const $ = cheerio.load(html);
  
  const scoreDiv = $('#game_area_metascore .score');
  if (scoreDiv.length) {
    const score = parseInt(scoreDiv.text().trim(), 10);
    const link = $('a[href*="metacritic.com"]').attr('href');
    return { score, link: link || null };
  }
  
  return null;
}

/**
 * Extract Steam Deck compatibility from HTML
 */
function extractSteamDeckCompat(html) {
  // Look for deck compatibility in the page
  const deckMatch = html.match(/data-deck-compat="(\d)"/);
  if (deckMatch) {
    const compatLevel = parseInt(deckMatch[1], 10);
    const labels = ['Unknown', 'Unsupported', 'Playable', 'Verified'];
    return {
      level: compatLevel,
      status: labels[compatLevel] || 'Unknown'
    };
  }
  
  // Alternative: look for text indicators
  if (html.includes('Steam Deck Verified')) {
    return { level: 3, status: 'Verified' };
  }
  if (html.includes('Steam Deck Playable')) {
    return { level: 2, status: 'Playable' };
  }
  if (html.includes('Steam Deck Unsupported')) {
    return { level: 1, status: 'Unsupported' };
  }
  
  return null;
}

/**
 * Parse supported languages string
 */
function parseLanguages(languagesStr) {
  if (!languagesStr) return [];
  
  // Remove HTML tags
  const cleanStr = languagesStr.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  
  // Split by comma
  const languages = cleanStr.split(',').map(lang => {
    const trimmed = lang.trim();
    // Check for full audio indicator (*)
    const hasFullAudio = trimmed.includes('*');
    return {
      name: trimmed.replace(/\*/g, '').trim(),
      full_audio: hasFullAudio
    };
  });
  
  return languages;
}

/**
 * Extract DLC information from package groups
 */
function extractDLCInfo(packageGroups, dlcIds) {
  const dlcList = [];
  
  if (!packageGroups || !dlcIds) return dlcList;
  
  // DLC info is limited in the API, would need individual calls for each DLC
  // Return basic info for now
  dlcIds.forEach(id => {
    dlcList.push({
      appid: id,
      name: null, // Would require separate API call
      price: null,
    });
  });
  
  return dlcList;
}

/**
 * Get game details from Steam Store API
 */
async function getGameDetails(appId, options = {}) {
  const { 
    countryCode = 'US', 
    language = 'en',
    includeHtml = true 
  } = options;
  
  const url = `${STEAM_STORE_API}?appids=${appId}&cc=${countryCode}&l=${language}`;
  
  return withRetry(async () => {
    const response = await client.get(url);
    
    if (response.status !== 200) {
      throw new Error(`Steam API returned status ${response.status}`);
    }
    
    const data = response.data;
    
    if (!data || !data[appId]) {
      throw new Error('Invalid response format from Steam API');
    }
    
    const appData = data[appId];
    
    if (!appData.success) {
      const error = new Error('Game not found or unavailable');
      error.statusCode = 404;
      throw error;
    }
    
    return appData.data;
  });
}

/**
 * Get game reviews summary
 */
async function getGameReviews(appId, options = {}) {
  const { language = 'all' } = options;
  
  const url = `${STEAM_REVIEWS_API}/${appId}?json=1&language=${language}&purchase_type=all&num_per_page=0`;
  
  return withRetry(async () => {
    const response = await client.get(url);
    
    if (response.status !== 200) {
      throw new Error(`Reviews API returned status ${response.status}`);
    }
    
    const data = response.data;
    
    if (!data.success) {
      return null;
    }
    
    const summary = data.query_summary || {};
    
    return {
      review_score: summary.review_score,
      review_score_description: summary.review_score_desc,
      total_positive: summary.total_positive,
      total_negative: summary.total_negative,
      total_reviews: summary.total_reviews,
    };
  });
}

/**
 * Get full game data by combining API and HTML scraping
 */
async function scrapeGame(appId, options = {}) {
  // Initialize session if needed
  if (Object.keys(cookies).length === 0) {
    await initSession();
  }
  
  // Get API data
  const apiData = await getGameDetails(appId, options);
  
  // Get reviews data
  const reviewsData = await getGameReviews(appId, options);
  
  // Get HTML page for additional data
  let htmlData = {};
  try {
    const storeUrl = `${STEAM_APP_URL}/${appId}`;
    const htmlResponse = await client.get(storeUrl);
    const html = htmlResponse.data;
    
    htmlData = {
      user_tags: extractUserTags(html),
      metacritic: extractMetacritic(html),
      steam_deck: extractSteamDeckCompat(html),
    };
  } catch (error) {
    console.warn(`Failed to fetch HTML for ${appId}:`, error.message);
  }
  
  // Combine all data
  return normalizeGameData(appId, apiData, reviewsData, htmlData);
}

/**
 * Normalize and structure game data
 */
function normalizeGameData(appId, apiData, reviewsData, htmlData) {
  // Parse system requirements
  const pcReq = apiData.pc_requirements || {};
  const macReq = apiData.mac_requirements || {};
  const linuxReq = apiData.linux_requirements || {};
  
  // Parse price info
  const priceInfo = apiData.price_overview || null;
  
  // Parse supported languages
  const languages = parseLanguages(apiData.supported_languages || '');
  
  // Build normalized response
  return {
    // Core Info
    appid: parseInt(appId, 10),
    name: apiData.name,
    type: apiData.type,
    short_description: apiData.short_description,
    detailed_description: apiData.detailed_description,
    about_the_game: apiData.about_the_game,
    
    // Media
    header_image: apiData.header_image,
    capsule_image: apiData.capsule_image,
    capsule_imagev5: apiData.capsule_imagev5,
    background: apiData.background,
    background_raw: apiData.background_raw,
    screenshots: (apiData.screenshots || []).map(ss => ({
      id: ss.id,
      path_thumbnail: ss.path_thumbnail,
      path_full: ss.path_full,
    })),
    movies: (apiData.movies || []).map(movie => ({
      id: movie.id,
      name: movie.name,
      thumbnail: movie.thumbnail,
      webm: movie.webm || null,
      mp4: movie.mp4 || null,
      highlight: movie.highlight,
    })),
    
    // Pricing
    is_free: apiData.is_free,
    pricing: priceInfo ? {
      currency: priceInfo.currency,
      initial: priceInfo.initial,
      final: priceInfo.final,
      discount_percent: priceInfo.discount_percent,
      initial_formatted: priceInfo.initial_formatted,
      final_formatted: priceInfo.final_formatted,
    } : null,
    packages: apiData.packages || [],
    package_groups: apiData.package_groups || [],
    
    // DLC
    dlc: apiData.dlc || [],
    dlc_count: (apiData.dlc || []).length,
    
    // Metadata
    developers: apiData.developers || [],
    publishers: apiData.publishers || [],
    genres: (apiData.genres || []).map(g => ({
      id: g.id,
      name: g.description,
    })),
    categories: (apiData.categories || []).map(c => ({
      id: c.id,
      name: c.description,
    })),
    tags: htmlData.user_tags || [],
    release_date: apiData.release_date ? {
      coming_soon: apiData.release_date.coming_soon,
      date: apiData.release_date.date,
    } : null,
    
    // Languages
    supported_languages: languages,
    
    // Age Rating
    required_age: apiData.required_age,
    content_descriptors: apiData.content_descriptors || {},
    ratings: apiData.ratings || {},
    
    // System Requirements
    platforms: apiData.platforms || {},
    system_requirements: {
      pc: {
        minimum: pcReq.minimum ? parseSystemRequirements(pcReq.minimum) : null,
        recommended: pcReq.recommended ? parseSystemRequirements(pcReq.recommended) : null,
        raw_minimum: pcReq.minimum || null,
        raw_recommended: pcReq.recommended || null,
      },
      mac: {
        minimum: macReq.minimum ? parseSystemRequirements(macReq.minimum) : null,
        recommended: macReq.recommended ? parseSystemRequirements(macReq.recommended) : null,
        raw_minimum: macReq.minimum || null,
        raw_recommended: macReq.recommended || null,
      },
      linux: {
        minimum: linuxReq.minimum ? parseSystemRequirements(linuxReq.minimum) : null,
        recommended: linuxReq.recommended ? parseSystemRequirements(linuxReq.recommended) : null,
        raw_minimum: linuxReq.minimum || null,
        raw_recommended: linuxReq.recommended || null,
      },
    },
    
    // Reviews
    reviews: reviewsData,
    recommendations: apiData.recommendations ? apiData.recommendations.total : null,
    
    // Community
    achievements: apiData.achievements ? {
      total: apiData.achievements.total,
      highlighted: apiData.achievements.highlighted || [],
    } : null,
    metacritic: htmlData.metacritic,
    
    // Platform Support
    controller_support: apiData.controller_support || null,
    steam_deck: htmlData.steam_deck,
    
    // Additional
    website: apiData.website,
    support_info: apiData.support_info,
    legal_notice: apiData.legal_notice,
    ext_user_account_notice: apiData.ext_user_account_notice,
  };
}

/**
 * Search games on Steam
 */
async function searchGames(query, options = {}) {
  const { count = 10 } = options;
  
  const url = `${STEAM_SEARCH_URL}?term=${encodeURIComponent(query)}&json=1&count=${count}`;
  
  return withRetry(async () => {
    const response = await client.get(url);
    
    if (response.status !== 200) {
      throw new Error(`Search returned status ${response.status}`);
    }
    
    const data = response.data;
    const items = data.items || [];
    
    return items.map(item => {
      // Extract appid from logo URL if not directly available
      let appid = item.id;
      if (!appid && item.logo) {
        const match = item.logo.match(/\/apps\/(\d+)\//);
        appid = match ? parseInt(match[1], 10) : null;
      }
      
      return {
        appid,
        name: item.name,
      };
    }).filter(item => item.name && item.appid);
  });
}

/**
 * Get all apps list (for search/indexing)
 */
async function getAllApps() {
  return withRetry(async () => {
    const response = await client.get(STEAM_APP_LIST_API);
    
    if (response.status !== 200) {
      throw new Error(`App list API returned status ${response.status}`);
    }
    
    const apps = response.data?.applist?.apps || [];
    
    // Filter out apps with empty names
    return apps.filter(app => app.name && app.name.trim());
  });
}

/**
 * Get media only for a game
 */
async function getGameMedia(appId, options = {}) {
  const apiData = await getGameDetails(appId, options);
  
  return {
    appid: parseInt(appId, 10),
    name: apiData.name,
    header_image: apiData.header_image,
    capsule_image: apiData.capsule_image,
    capsule_imagev5: apiData.capsule_imagev5,
    background: apiData.background,
    background_raw: apiData.background_raw,
    screenshots: apiData.screenshots || [],
    movies: apiData.movies || [],
  };
}

/**
 * Get requirements only for a game
 */
async function getGameRequirements(appId, options = {}) {
  const apiData = await getGameDetails(appId, options);
  
  const pcReq = apiData.pc_requirements || {};
  const macReq = apiData.mac_requirements || {};
  const linuxReq = apiData.linux_requirements || {};
  
  return {
    appid: parseInt(appId, 10),
    name: apiData.name,
    platforms: apiData.platforms,
    pc_requirements: {
      minimum: pcReq.minimum ? parseSystemRequirements(pcReq.minimum) : null,
      recommended: pcReq.recommended ? parseSystemRequirements(pcReq.recommended) : null,
      raw_minimum: pcReq.minimum || null,
      raw_recommended: pcReq.recommended || null,
    },
    mac_requirements: {
      minimum: macReq.minimum ? parseSystemRequirements(macReq.minimum) : null,
      recommended: macReq.recommended ? parseSystemRequirements(macReq.recommended) : null,
      raw_minimum: macReq.minimum || null,
      raw_recommended: macReq.recommended || null,
    },
    linux_requirements: {
      minimum: linuxReq.minimum ? parseSystemRequirements(linuxReq.minimum) : null,
      recommended: linuxReq.recommended ? parseSystemRequirements(linuxReq.recommended) : null,
      raw_minimum: linuxReq.minimum || null,
      raw_recommended: linuxReq.recommended || null,
    },
  };
}

/**
 * Get reviews for a game
 */
async function getGameReviewsDetailed(appId, options = {}) {
  const { 
    language = 'all',
    filter = 'all', // all, recent, updated, all_time
    purchaseType = 'all', // all, steam, non_steam_purchase
    numPerPage = 20,
    cursor = '*',
  } = options;
  
  const url = `${STEAM_REVIEWS_API}/${appId}?json=1&language=${language}&filter=${filter}&purchase_type=${purchaseType}&num_per_page=${numPerPage}&cursor=${cursor}`;
  
  return withRetry(async () => {
    const response = await client.get(url);
    
    if (response.status !== 200) {
      throw new Error(`Reviews API returned status ${response.status}`);
    }
    
    const data = response.data;
    
    return {
      appid: parseInt(appId, 10),
      success: data.success === 1,
      query_summary: data.query_summary,
      reviews: (data.reviews || []).map(review => ({
        recommendationid: review.recommendationid,
        author: {
          steamid: review.author?.steamid,
          num_games_owned: review.author?.num_games_owned,
          num_reviews: review.author?.num_reviews,
          playtime_forever: review.author?.playtime_forever,
          playtime_last_two_weeks: review.author?.playtime_last_two_weeks,
          last_played: review.author?.last_played,
        },
        language: review.language,
        review: review.review,
        timestamp_created: review.timestamp_created,
        timestamp_updated: review.timestamp_updated,
        voted_up: review.voted_up,
        votes_up: review.votes_up,
        votes_funny: review.votes_funny,
        weighted_vote_score: review.weighted_vote_score,
        comment_count: review.comment_count,
        steam_purchase: review.steam_purchase,
        received_for_free: review.received_for_free,
        written_during_early_access: review.written_during_early_access,
      })),
      cursor: data.cursor,
    };
  });
}

module.exports = {
  scrapeGame,
  getGameDetails,
  getGameReviews,
  getGameMedia,
  getGameRequirements,
  getGameReviewsDetailed,
  searchGames,
  getAllApps,
  initSession,
  parseSystemRequirements,
};
