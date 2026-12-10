require('dotenv').config();

const config = {
  discord: {
    token: process.env.DISCORD_TOKEN,
    channelId: process.env.DISCORD_CHANNEL_ID,
  },
  
  sources: {
    brightonUnderground: {
      url: process.env.SOURCE_BRIGHTONUNDERGROUND_API || 'https://brightonunderground.com/api/gigs',
    }
  },
  
  schedule: {
    cron: process.env.SCHEDULE_CRON || '0 12 * * 1',
    timezone: process.env.TZ || 'Europe/London',
  },

  krillion: {
    webhookUrl: process.env.KRILLION_WEBHOOK_URL,
    launchCommandId: process.env.KRILLION_LAUNCH_COMMAND_ID || '1552540741631352883',
  },
  
  debug: process.env.DEBUG === 'true',
};

// Validate required environment variables
function validateConfig() {
  const required = [
    'DISCORD_TOKEN', 
    'DISCORD_CHANNEL_ID'
  ];
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    console.error('Missing required environment variables:', missing.join(', '));
    console.error('Please check your .env file and ensure all required variables are set.');
    process.exit(1);
  }
}

module.exports = { config, validateConfig };
