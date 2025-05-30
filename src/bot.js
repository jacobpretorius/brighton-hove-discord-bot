const { Client, GatewayIntentBits, Partials } = require('discord.js');
const cron = require('node-cron');
const { config } = require('./config');
const GigParser = require('./gigParser');
const DiscordFormatter = require('./discordFormatter');

class BrightonHoveBot {
  constructor() {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.DirectMessages,
      ],
      partials: [
        Partials.Channel,
        Partials.Message,
      ]
    });

    this.gigParser = new GigParser();
    this.formatter = new DiscordFormatter();
    this.isReady = false;
    
    this.setupEventHandlers();
  }

  setupEventHandlers() {
    this.client.once('ready', () => {
      console.log(`✅ Bot is ready! Logged in as ${this.client.user.tag}`);
      console.log(`🎯 Monitoring channel: ${config.discord.channelId}`);
      console.log(`📅 Scheduled to post: ${config.schedule.cron} (${config.schedule.timezone})`);
      this.isReady = true;
      this.setupScheduledPosting();
    });

    this.client.on('messageCreate', async (message) => {
      if (message.author.bot) return;
      
      // Handle direct messages
      if (message.guildId === null) {
        // Check for !gigs command in DMs first
        if (message.content.startsWith('!gigs')) {
          await this.handleGigsCommand(message);
          return;
        }
        
        // Default DM response
        await message.reply('Have you seen Dan Lester?');
        return;
      }
      
      // Handle !gigs command in guild channels
      if (message.content.startsWith('!gigs')) {
        await this.handleGigsCommand(message);
      }
    });

    this.client.on('error', (error) => {
      console.error('Discord client error:', error);
    });

    this.client.on('warn', (warning) => {
      if (config.debug) {
        console.warn('Discord client warning:', warning);
      }
    });
  }

  setupScheduledPosting() {
    if (!cron.validate(config.schedule.cron)) {
      console.error('❌ Invalid cron schedule:', config.schedule.cron);
      return;
    }

    console.log(`⏰ Setting up scheduled posting with cron: ${config.schedule.cron}`);
    
    cron.schedule(config.schedule.cron, async () => {
      await this.postWeeklyGigs();
    }, {
      scheduled: true,
      timezone: config.schedule.timezone
    });

    console.log(`📅 Next scheduled post: ${this.getNextScheduledTime()}`);
  }

  getNextScheduledTime() {
    try {
      const cronParser = require('node-cron');
      // This is a simple approximation - in production you might want a more sophisticated cron parser
      return 'Next Monday at 12:00 PM';
    } catch (error) {
      return 'Unknown';
    }
  }

  async postWeeklyGigs() {
    try {
      console.log('🚀 Starting scheduled weekly gig post...');
      
      const channel = await this.client.channels.fetch(config.discord.channelId);
      if (!channel) {
        console.error('❌ Could not find channel:', config.discord.channelId);
        return;
      }

      const gigData = await this.gigParser.getCurrentWeekGigs();
      
      if (gigData.success) {
        const embeds = this.formatter.formatWeeklyGigSummary(gigData);
        await channel.send({ embeds });
        
        console.log(`✅ Posted weekly gigs summary (${gigData.gigs.length} gigs found)`);
      } else {
        const errorEmbeds = this.formatter.createErrorEmbed(gigData.error);
        await channel.send({ embeds: errorEmbeds });
        
        console.error('❌ Error in scheduled post:', gigData.error);
      }
    } catch (error) {
      console.error('❌ Error posting weekly gigs:', error);
    }
  }

  async handleGigsCommand(message) {
    try {
      const loadingMessage = await message.reply('🔍 Fetching this week\'s gigs...');
      
      const gigData = await this.gigParser.getCurrentWeekGigs();
      
      if (gigData.success) {
        const embeds = this.formatter.formatWeeklyGigSummary(gigData);
        await loadingMessage.edit({ content: '', embeds });
      } else {
        const errorEmbeds = this.formatter.createErrorEmbed(gigData.error);
        await loadingMessage.edit({ content: '', embeds: errorEmbeds });
      }
    } catch (error) {
      console.error('Error handling gigs command:', error);
      await message.reply('❌ Sorry, something went wrong while fetching the gigs.');
    }
  }

  async start() {
    try {
      await this.client.login(config.discord.token);
    } catch (error) {
      console.error('❌ Failed to start bot:', error);
      process.exit(1);
    }
  }

  async stop() {
    console.log('🛑 Shutting down bot...');
    this.client.destroy();
  }
}

module.exports = BrightonHoveBot; 