const { EmbedBuilder, escapeMarkdown } = require('discord.js');
const moment = require('moment');
const { config } = require('./config');

class DiscordFormatter {
  constructor() {
    this.maxFieldLength = 1024;
    this.maxDescriptionLength = 4096;
    this.maxFieldsPerEmbed = 25;
    this.maxEmbedSize = 5000; // Leave a small buffer
  }

  formatWeeklyGigSummary(gigData) {
    const { gigs, weekRange, totalFound } = gigData;
    
    if (gigs.length === 0) {
      return this.createNoGigsEmbed(weekRange);
    }

    const gigsByDate = this.groupGigsByDate(gigs);
    const embeds = [];

    // Create a main summary embed
    const summaryEmbed = new EmbedBuilder()
      .setTitle('🎵 This Week\'s Gigs in Brighton & Hove')
      .setDescription(this.createWeekSummaryDescription(weekRange, gigs.length, totalFound))
      .setColor(0x5865F2)
      .setTimestamp();
    
    embeds.push(summaryEmbed);

    // Create one embed for each day
    Object.keys(gigsByDate).forEach(dateKey => {
      const dateGigs = gigsByDate[dateKey];
      const dayEmbed = new EmbedBuilder()
        .setTitle(`📅 ${dateGigs[0].dateString}`)
        .setColor(0x5865F2)
        .setDescription(this.formatGigsForDate(dateGigs));
      
      embeds.push(dayEmbed);
    });
    
    return embeds;
  }

  formatDayGigSummary(gigData, dateFilter) {
    const { gigs, totalFound, dateDescription } = gigData;
    
    if (gigs.length === 0) {
      return this.createNoDayGigsEmbed(dateDescription);
    }

    const embeds = [];

    // Create a main summary embed for the specific day
    const summaryEmbed = new EmbedBuilder()
      .setTitle(`🎵 ${dateDescription} Gigs in Brighton & Hove`)
      .setDescription(this.createDaySummaryDescription(dateDescription, gigs.length, totalFound))
      .setColor(0x5865F2)
      .setTimestamp();

    // If there are gigs, format them with length checking
    if (gigs.length > 0) {
      const gigsDescription = this.formatGigsForDate(gigs);
      
      // Check if the description exceeds Discord's field value limit
      if (gigsDescription.length <= this.maxFieldLength) {
        summaryEmbed.addFields([
          { name: '🎪 Gigs', value: gigsDescription, inline: false }
        ]);
      } else {
        // Split into multiple embeds if too long
        const gigParts = this.splitFieldValue(gigsDescription);
        
        // Add first part to summary embed
        summaryEmbed.addFields([
          { name: '🎪 Gigs', value: gigParts[0], inline: false }
        ]);
        
        // Create additional embeds for remaining parts
        for (let i = 1; i < gigParts.length; i++) {
          const additionalEmbed = new EmbedBuilder()
            .setTitle(`🎵 ${dateDescription} Gigs (continued)`)
            .setColor(0x5865F2)
            .addFields([
              { name: '🎪 More Gigs', value: gigParts[i], inline: false }
            ]);
          embeds.push(additionalEmbed);
        }
      }
    }
    
    embeds.unshift(summaryEmbed);
    
    return embeds;
  }

  groupGigsByDate(gigs) {
    const grouped = {};
    
    gigs.forEach(gig => {
      const dateKey = gig.date.format('YYYY-MM-DD');
      if (!grouped[dateKey]) {
        grouped[dateKey] = [];
      }
      grouped[dateKey].push(gig);
    });
    
    return grouped;
  }

  formatGigsForDate(gigs) {
    return gigs.map(gig => {
      const artist = `**${escapeMarkdown(gig.title, { maskedLink: true })}**`;
      const venue = escapeMarkdown(gig.location, { maskedLink: true });
      const link = gig.link ? `[link](${gig.link})` : '';
      
      if (link) {
        return `${artist} at ${venue} • ${link}`;
      } else {
        return `${artist} at ${venue}`;
      }
    }).join('\n');
  }

  createWeekSummaryDescription(weekRange, currentWeekCount, totalFound) {
    const weekText = `**Week of ${weekRange.start} - ${weekRange.end}**`;
    const countText = `Found **${currentWeekCount}** gigs this week`;
    const sourceText = `Source: [brightonunderground.com](https://brightonunderground.com)`;
    
    let description = `${weekText}\n${countText}\n${sourceText}`;
    
    return description;
  }

  createDaySummaryDescription(dateDescription, gigCount, totalFound) {
    const dayText = `**${dateDescription}**`;
    const countText = gigCount === 1 
      ? `Found **${gigCount}** gig for this day`
      : `Found **${gigCount}** gigs for this day`;
    const sourceText = `Source: [brightonunderground.com](https://brightonunderground.com)`;
    
    let description = `${dayText}\n${countText}\n${sourceText}`;
    
    return description;
  }

  createNoGigsEmbed(weekRange) {
    const embed = new EmbedBuilder()
      .setTitle('🎵 This Week\'s Gigs in Brighton & Hove')
      .setDescription(`**Week of ${weekRange.start} - ${weekRange.end}**\n\nNo gigs found for this week. Check back later!`)
      .setColor(0x99AAB5)
      .setTimestamp()
      .setFooter({ 
        text: 'Last updated',
        iconURL: 'https://cdn.discordapp.com/embed/avatars/0.png'
      });

    return [embed];
  }

  createNoDayGigsEmbed(dateDescription) {
    const embed = new EmbedBuilder()
      .setTitle(`🎵 ${dateDescription} Gigs in Brighton & Hove`)
      .setDescription(`**${dateDescription}**\n\nNo gigs found for this day. Check back later!`)
      .setColor(0x99AAB5)
      .setTimestamp()
      .setFooter({ 
        text: 'Last updated',
        iconURL: 'https://cdn.discordapp.com/embed/avatars/0.png'
      });

    return [embed];
  }

  createErrorEmbed(error) {
    const embed = new EmbedBuilder()
      .setTitle('❌ Error Fetching Gigs')
      .setDescription(`Sorry, I couldn't fetch this week's gigs.\n\n**Error:** ${error}`)
      .setColor(0xED4245)
      .setTimestamp()
      .setFooter({ 
        text: 'Please try again later',
        iconURL: 'https://cdn.discordapp.com/embed/avatars/0.png'
      });

    return [embed];
  }

  createTestEmbed() {
    const embed = new EmbedBuilder()
      .setTitle('🤖 Bot Test')
      .setDescription('Brighton & Hove gig bot is running successfully!')
      .setColor(0x57F287)
      .setTimestamp()
      .addFields(
        { name: 'Status', value: '✅ Online', inline: true },
        { name: 'Next Update', value: this.getNextUpdateTime(), inline: true }
      )
      .setFooter({ 
        text: 'Test completed',
        iconURL: 'https://cdn.discordapp.com/embed/avatars/0.png'
      });

    return [embed];
  }

  getNextUpdateTime() {
    const now = moment();
    const nextMonday = moment().day(1).hour(12).minute(0).second(0);
    
    // If it's already past Monday 12pm this week, get next Monday
    if (nextMonday.isBefore(now)) {
      nextMonday.add(1, 'week');
    }
    
    return nextMonday.format('dddd, MMMM Do [at] h:mm A');
  }

  formatGigList(gigs) {
    if (gigs.length === 0) {
      return 'No gigs found.';
    }

    return gigs.map((gig, index) => {
      const number = index + 1;
      const date = gig.dateString;
      const venue = escapeMarkdown(gig.location, { maskedLink: true });
      const title = escapeMarkdown(gig.title, { maskedLink: true });
      const link = gig.link ? ` • [link](${gig.link})` : '';
      
      return `**${number}.** ${date}\n${venue}: ${title}${link}`;
    }).join('\n\n');
  }

  splitFieldValue(fieldValue) {
    const lines = fieldValue.split('\n');
    const parts = [];
    let currentPart = '';
    
    for (const line of lines) {
      // Check if adding this line would exceed the limit
      const testLength = currentPart.length + (currentPart ? 1 : 0) + line.length; // +1 for newline
      
      if (testLength <= this.maxFieldLength) {
        if (currentPart) currentPart += '\n';
        currentPart += line;
      } else {
        // Save current part and start a new one
        if (currentPart) {
          parts.push(currentPart);
        }
        currentPart = line;
      }
    }
    
    // Add the last part
    if (currentPart) {
      parts.push(currentPart);
    }
    
    return parts;
  }
}

module.exports = DiscordFormatter;
