const { validateConfig } = require('./config');
const BrightonHoveBot = require('./bot');

// Validate configuration before starting
console.log('🔧 Validating configuration...');
validateConfig();

// Create and start the bot
const bot = new BrightonHoveBot();

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Received SIGINT, shutting down gracefully...');
  await bot.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
  await bot.stop();
  process.exit(0);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('💥 Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Start the bot
console.log('🚀 Starting Brighton & Hove Discord Bot...');
bot.start(); 