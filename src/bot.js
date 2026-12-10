const { Client, GatewayIntentBits, Partials } = require('discord.js');
const cron = require('node-cron');
const { config } = require('./config');
const GigParser = require('./gigParser');
const DiscordFormatter = require('./discordFormatter');
const DateUtils = require('./dateUtils');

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
    this.krillionReminderTask = null;
    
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

    console.log(`📅 Next scheduled post: ${config.schedule.cron}`);
  }

  async postKrillionReminder() {
    // Discord only renders a clickable command mention when the ID matches a real command.
    const { launchCommandId } = config.krillion;
    const launch = /^\d{17,20}$/.test(launchCommandId ?? '') ? `</launch:${launchCommandId}>` : '`/launch`';

    try {
      const response = await fetch(config.krillion.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: `🦐 **Today's Krillion dive is live!** Click ${launch} to play.`,
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });

      if (!response.ok) {
        console.error(`❌ Krillion reminder failed (HTTP ${response.status})`);
      }
    } catch (error) {
      console.error('❌ Krillion reminder request failed:', error.name);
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
        for (const embed of embeds) {
          await channel.send({ embeds: [embed] });
        }
        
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
      // Parse the command arguments
      const args = message.content.slice(5).trim().split(/\s+/); // Remove "!gigs" and split remaining args
      const dateFilter = DateUtils.parseGigsCommandDate(args.length > 0 ? args : null);
      
      if (dateFilter === null) {
        await message.reply('❌ I couldn\'t understand that date format. Try:\n• `!gigs` - this week from today\n• `!gigs today` - today\'s gigs\n• `!gigs monday` - next Monday\n• `!gigs 25th jan` - specific date');
        return;
      }

      const loadingMessage = await message.reply(
        dateFilter.type === 'day' 
          ? `🔍 Fetching gigs for ${dateFilter.description}...`
          : '🔍 Fetching this week\'s gigs...'
      );
      
      const gigData = await this.gigParser.getGigsByDate(dateFilter);
      
      if (gigData.success) {
        const embeds = dateFilter.type === 'day' 
          ? this.formatter.formatDayGigSummary(gigData, dateFilter)
          : this.formatter.formatWeeklyGigSummary(gigData);
        
        // Edit the original message with the first embed
        if (embeds.length > 0) {
          await loadingMessage.edit({ content: '', embeds: [embeds.shift()] });
        } else {
          const noGigsMessage = dateFilter.type === 'day' 
            ? `No gigs found for ${dateFilter.description}.`
            : 'No gigs found for the upcoming week.';
          await loadingMessage.edit({ content: noGigsMessage, embeds: [] });
          return;
        }
        
        // Send the rest of the embeds as separate messages
        for (const embed of embeds) {
          await message.channel.send({ embeds: [embed] });
        }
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

      if (config.krillion.webhookUrl) {
        this.krillionReminderTask = cron.schedule('0 9 * * *', () => this.postKrillionReminder(), {
          timezone: config.schedule.timezone,
        });
        console.log(`📅 Krillion reminder scheduled daily at 09:00 (${config.schedule.timezone})`);
      }
    } catch (error) {
      console.error('❌ Failed to start bot:', error);
      process.exit(1);
    }
  }

  async stop() {
    console.log('🛑 Shutting down bot...');
    this.krillionReminderTask?.destroy();
    this.client.destroy();
  }
}

module.exports = BrightonHoveBot;
