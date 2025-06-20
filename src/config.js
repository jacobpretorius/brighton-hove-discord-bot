require('dotenv').config();

const config = {
  discord: {
    token: process.env.DISCORD_TOKEN,
    channelId: process.env.DISCORD_CHANNEL_ID,
  },
  
  sources: {
    rivalCults: {
      url: process.env.SOURCE_RIVALCULTS_URL,
    },
    brightonGigs: {
      url: process.env.SOURCE_BRIGHTONGIGS_JSON,
    }
  },
  
  schedule: {
    cron: process.env.SCHEDULE_CRON || '0 12 * * 1',
    timezone: process.env.TZ || 'Europe/London',
  },
  
  debug: process.env.DEBUG === 'true',
};

// Validate required environment variables
function validateConfig() {
  const required = [
    'DISCORD_TOKEN', 
    'DISCORD_CHANNEL_ID', 
    'SOURCE_RIVALCULTS_URL',
    'SOURCE_BRIGHTONGIGS_JSON'
  ];
  const missing = required.filter(key => !process.env[key]);
  
  if (missing.length > 0) {
    console.error('Missing required environment variables:', missing.join(', '));
    console.error('Please check your .env file and ensure all required variables are set.');
    process.exit(1);
  }
}

module.exports = { config, validateConfig }; 