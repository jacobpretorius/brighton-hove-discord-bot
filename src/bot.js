const {
  Client, Events, GatewayIntentBits, InteractionContextType, MessageFlags, Partials, Routes, SlashCommandBuilder,
} = require('discord.js');
const cron = require('node-cron');
const { config } = require('./config');
const GigParser = require('./gigParser');
const DiscordFormatter = require('./discordFormatter');
const DateUtils = require('./dateUtils');

const gigsSlashCommand = new SlashCommandBuilder()
  .setName('gigs')
  .setDescription('Find gigs in Brighton & Hove for this week or a specific day')
  .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM)
  .addStringOption(option => option
    .setName('date')
    .setDescription('Optional: today, a weekday, or a date such as 25th Jan or 2027-01-25'));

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
    this.client.once(Events.ClientReady, async () => {
      console.log(`✅ Bot is ready! Logged in as ${this.client.user.tag}`);
      console.log(`🎯 Monitoring channel: ${config.discord.channelId}`);
      console.log(`📅 Scheduled to post: ${config.schedule.cron} (${config.schedule.timezone})`);
      this.isReady = true;
      this.setupScheduledPosting();

      try {
        await this.client.application.commands.create(gigsSlashCommand);
        console.log('✅ Registered /gigs');
      } catch (error) {
        console.error('❌ Could not register /gigs:', error);
      }
    });

    this.client.on(Events.InteractionCreate, async (interaction) => {
      if (!interaction.isChatInputCommand() || interaction.commandName !== gigsSlashCommand.name) return;

      try {
        await this.handleGigsInteraction(interaction);
      } catch (error) {
        console.error('Error responding to /gigs:', error);
      }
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
        const messages = this.formatter.formatWeeklyGigSummary(gigData);
        for (const payload of messages) {
          await channel.send(payload);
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
      const args = message.content.slice(5).trim();
      const dateFilter = DateUtils.parseGigsCommandDate(args ? args.split(/\s+/) : []);
      
      if (dateFilter === null) {
        await message.reply('❌ I couldn\'t understand that date format. Try:\n• `!gigs` - this week from today\n• `!gigs today` - today\'s gigs\n• `!gigs monday` - next Monday\n• `!gigs 25th jan` - specific date');
        return;
      }

      const loadingMessage = await message.reply(
        dateFilter.type === 'day' 
          ? `🔍 Fetching gigs for ${dateFilter.description}...`
          : '🔍 Fetching this week\'s gigs...'
      );
      
      const [first, ...rest] = await this.getGigCommandMessages(dateFilter);

      if (first.components) {
        // Discord requires null when clearing content, but discord.js 14.19 serializes it as ''.
        await this.client.rest.patch(Routes.channelMessage(loadingMessage.channelId, loadingMessage.id), {
          body: {
            content: null,
            flags: first.flags,
            components: first.components,
            allowed_mentions: first.allowedMentions,
          },
        });

        for (const payload of rest) {
          await message.channel.send(payload);
        }
      } else {
        await loadingMessage.edit({ content: '', ...first });
      }
    } catch (error) {
      console.error('Error handling gigs command:', error);
      await message.reply('❌ Sorry, something went wrong while fetching the gigs.');
    }
  }

  async getGigCommandMessages(dateFilter) {
    const gigData = await this.gigParser.getGigsByDate(dateFilter);
    if (!gigData.success) return [{ embeds: this.formatter.createErrorEmbed(gigData.error) }];

    return dateFilter.type === 'day'
      ? this.formatter.formatDayGigSummary(gigData)
      : this.formatter.formatWeeklyGigSummary(gigData);
  }

  async handleGigsInteraction(interaction) {
    const args = interaction.options.getString('date')?.trim();
    const dateFilter = DateUtils.parseGigsCommandDate(args ? args.split(/\s+/) : []);
    if (!dateFilter) {
      await interaction.reply({
        content: '❌ I couldn\'t understand that date. Try `today`, `monday`, `25th jan`, or `2027-01-25`.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.deferReply();
    try {
      const [first, ...rest] = await this.getGigCommandMessages(dateFilter);
      await interaction.editReply(first);
      for (const payload of rest) {
        await interaction.followUp(payload);
      }
    } catch (error) {
      console.error('Error handling /gigs:', error);
      const content = '❌ Sorry, something went wrong while fetching the gigs.';
      if (interaction.replied) {
        await interaction.followUp({ content });
      } else {
        await interaction.editReply({ content });
      }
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
