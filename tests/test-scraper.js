/**
 * Test script for Steam Scraper
 * Tests the scraper against real Steam game pages
 */

const scraper = require('../src/scraper');

// Test game IDs
const TEST_GAMES = [
  { appId: '730', name: 'Counter-Strike 2' },
  { appId: '570', name: 'Dota 2' },
  { appId: '271590', name: 'GTA V' },
  { appId: '1245620', name: 'Elden Ring' },
];

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function testGame(appId, expectedName) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Testing: ${expectedName} (AppID: ${appId})`);
  console.log('='.repeat(60));
  
  try {
    const startTime = Date.now();
    const gameData = await scraper.scrapeGame(appId);
    const duration = Date.now() - startTime;
    
    console.log(`✓ Fetched in ${duration}ms`);
    
    // Validate core fields
    console.log('\n--- Core Info ---');
    console.log(`  App ID: ${gameData.appid}`);
    console.log(`  Name: ${gameData.name}`);
    console.log(`  Type: ${gameData.type}`);
    console.log(`  Free: ${gameData.is_free}`);
    console.log(`  Short Description: ${gameData.short_description?.substring(0, 80)}...`);
    
    // Validate media
    console.log('\n--- Media ---');
    console.log(`  Header Image: ${gameData.header_image ? '✓' : '✗'}`);
    console.log(`  Capsule Image: ${gameData.capsule_image ? '✓' : '✗'}`);
    console.log(`  Background: ${gameData.background ? '✓' : '✗'}`);
    console.log(`  Screenshots: ${gameData.screenshots?.length || 0}`);
    console.log(`  Movies: ${gameData.movies?.length || 0}`);
    
    // Validate pricing
    console.log('\n--- Pricing ---');
    if (gameData.pricing) {
      console.log(`  Currency: ${gameData.pricing.currency}`);
      console.log(`  Initial: ${gameData.pricing.initial_formatted || gameData.pricing.initial}`);
      console.log(`  Final: ${gameData.pricing.final_formatted || gameData.pricing.final}`);
      console.log(`  Discount: ${gameData.pricing.discount_percent}%`);
    } else {
      console.log(`  Pricing: Not available (Free or region-locked)`);
    }
    
    // Validate metadata
    console.log('\n--- Metadata ---');
    console.log(`  Developers: ${gameData.developers?.join(', ') || 'N/A'}`);
    console.log(`  Publishers: ${gameData.publishers?.join(', ') || 'N/A'}`);
    console.log(`  Genres: ${gameData.genres?.map(g => g.name).join(', ') || 'N/A'}`);
    console.log(`  Categories: ${gameData.categories?.slice(0, 5).map(c => c.name).join(', ')}...`);
    console.log(`  Tags: ${gameData.tags?.slice(0, 5).join(', ')}...`);
    console.log(`  Release Date: ${gameData.release_date?.date || 'N/A'}`);
    
    // Validate languages
    console.log('\n--- Languages ---');
    console.log(`  Count: ${gameData.supported_languages?.length || 0}`);
    const languagesWithAudio = gameData.supported_languages?.filter(l => l.full_audio).length || 0;
    console.log(`  With Full Audio: ${languagesWithAudio}`);
    
    // Validate system requirements
    console.log('\n--- System Requirements ---');
    const pcReq = gameData.system_requirements?.pc;
    if (pcReq?.minimum) {
      console.log(`  PC Minimum OS: ${pcReq.minimum.os || 'N/A'}`);
      console.log(`  PC Minimum CPU: ${pcReq.minimum.processor || 'N/A'}`);
      console.log(`  PC Minimum RAM: ${pcReq.minimum.memory || 'N/A'}`);
      console.log(`  PC Minimum GPU: ${pcReq.minimum.graphics || 'N/A'}`);
    } else {
      console.log(`  PC Requirements: Not available`);
    }
    
    // Validate reviews
    console.log('\n--- Reviews ---');
    if (gameData.reviews) {
      console.log(`  Score Description: ${gameData.reviews.review_score_description}`);
      console.log(`  Total Positive: ${gameData.reviews.total_positive?.toLocaleString()}`);
      console.log(`  Total Negative: ${gameData.reviews.total_negative?.toLocaleString()}`);
      console.log(`  Total Reviews: ${gameData.reviews.total_reviews?.toLocaleString()}`);
    } else {
      console.log(`  Reviews: Not available`);
    }
    
    // Validate community
    console.log('\n--- Community ---');
    console.log(`  Recommendations: ${gameData.recommendations?.toLocaleString() || 'N/A'}`);
    console.log(`  Achievements: ${gameData.achievements?.total || 'N/A'}`);
    console.log(`  Metacritic: ${gameData.metacritic?.score || 'N/A'}`);
    console.log(`  Steam Deck: ${gameData.steam_deck?.status || 'N/A'}`);
    console.log(`  Controller Support: ${gameData.controller_support || 'N/A'}`);
    
    console.log('\n✓ Test passed!');
    return { success: true, data: gameData };
    
  } catch (error) {
    console.error(`\n✗ Test failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function testSearch() {
  console.log(`\n${'='.repeat(60)}`);
  console.log('Testing Search Functionality');
  console.log('='.repeat(60));
  
  try {
    const results = await scraper.searchGames('counter strike', { count: 5 });
    console.log(`✓ Found ${results.length} results`);
    results.forEach((game, i) => {
      console.log(`  ${i + 1}. ${game.name} (AppID: ${game.appid})`);
    });
    return { success: true, results };
  } catch (error) {
    console.error(`✗ Search failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function testMediaEndpoint(appId) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Testing Media Endpoint (AppID: ${appId})`);
  console.log('='.repeat(60));
  
  try {
    const media = await scraper.getGameMedia(appId);
    console.log(`✓ Media fetched`);
    console.log(`  Screenshots: ${media.screenshots?.length || 0}`);
    console.log(`  Movies: ${media.movies?.length || 0}`);
    return { success: true, media };
  } catch (error) {
    console.error(`✗ Media test failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function testRequirementsEndpoint(appId) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Testing Requirements Endpoint (AppID: ${appId})`);
  console.log('='.repeat(60));
  
  try {
    const reqs = await scraper.getGameRequirements(appId);
    console.log(`✓ Requirements fetched`);
    console.log(`  Windows: ${reqs.platforms?.windows ? '✓' : '✗'}`);
    console.log(`  Mac: ${reqs.platforms?.mac ? '✓' : '✗'}`);
    console.log(`  Linux: ${reqs.platforms?.linux ? '✓' : '✗'}`);
    return { success: true, requirements: reqs };
  } catch (error) {
    console.error(`✗ Requirements test failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function testReviewsEndpoint(appId) {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Testing Reviews Endpoint (AppID: ${appId})`);
  console.log('='.repeat(60));
  
  try {
    const reviews = await scraper.getGameReviewsDetailed(appId, { numPerPage: 3 });
    console.log(`✓ Reviews fetched`);
    console.log(`  Total Reviews: ${reviews.query_summary?.total_reviews?.toLocaleString()}`);
    console.log(`  Reviews returned: ${reviews.reviews?.length || 0}`);
    if (reviews.reviews?.length > 0) {
      const sample = reviews.reviews[0];
      console.log(`  Sample review: ${sample.review?.substring(0, 80)}...`);
    }
    return { success: true, reviews };
  } catch (error) {
    console.error(`✗ Reviews test failed: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function runAllTests() {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║                                                            ║
║           Steam Scraper Test Suite                         ║
║                                                            ║
║   Testing against real Steam Store pages                   ║
║                                                            ║
╚════════════════════════════════════════════════════════════╝
  `);
  
  // Initialize session
  console.log('Initializing session...');
  await scraper.initSession();
  console.log('Session initialized\n');
  
  const results = {
    games: [],
    search: null,
    media: null,
    requirements: null,
    reviews: null,
  };
  
  // Test each game
  for (const game of TEST_GAMES) {
    const result = await testGame(game.appId, game.name);
    results.games.push({
      appId: game.appId,
      name: game.name,
      ...result,
    });
    
    // Add delay between requests to avoid rate limiting
    await sleep(2000);
  }
  
  // Test search
  results.search = await testSearch();
  await sleep(2000);
  
  // Test media endpoint
  results.media = await testMediaEndpoint('730');
  await sleep(2000);
  
  // Test requirements endpoint
  results.requirements = await testRequirementsEndpoint('730');
  await sleep(2000);
  
  // Test reviews endpoint
  results.reviews = await testReviewsEndpoint('730');
  
  // Print summary
  console.log(`\n${'='.repeat(60)}`);
  console.log('TEST SUMMARY');
  console.log('='.repeat(60));
  
  const passedGames = results.games.filter(g => g.success).length;
  console.log(`Games tested: ${passedGames}/${results.games.length} passed`);
  
  results.games.forEach(g => {
    const status = g.success ? '✓' : '✗';
    console.log(`  ${status} ${g.name} (${g.appId})`);
  });
  
  console.log(`Search: ${results.search?.success ? '✓' : '✗'}`);
  console.log(`Media endpoint: ${results.media?.success ? '✓' : '✗'}`);
  console.log(`Requirements endpoint: ${results.requirements?.success ? '✓' : '✗'}`);
  console.log(`Reviews endpoint: ${results.reviews?.success ? '✓' : '✗'}`);
  
  // Save sample output
  const successfulGame = results.games.find(g => g.success);
  if (successfulGame) {
    const fs = require('fs');
    const sampleOutput = {
      ...successfulGame.data,
      _note: 'This is sample output from the Steam Scraper API',
      _disclaimer: 'For educational purposes only',
      _tested_at: new Date().toISOString(),
    };
    
    fs.writeFileSync(
      './tests/sample-output.json',
      JSON.stringify(sampleOutput, null, 2)
    );
    console.log('\n✓ Sample output saved to tests/sample-output.json');
  }
  
  console.log('\nAll tests completed!');
  return results;
}

// Run tests
runAllTests().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
