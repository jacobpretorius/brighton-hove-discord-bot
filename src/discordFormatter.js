const { EmbedBuilder } = require('discord.js');
const moment = require('moment');
const { config } = require('./config');

class DiscordFormatter {
  constructor() {
    this.maxFieldLength = 1024;
    this.maxDescriptionLength = 4096;
    this.maxFieldsPerEmbed = 25;
  }

  formatWeeklyGigSummary(gigData) {
    const { gigs, weekRange, totalFound } = gigData;
    
    if (gigs.length === 0) {
      return this.createNoGigsEmbed(weekRange);
    }

    // Group gigs by date
    const gigsByDate = this.groupGigsByDate(gigs);
    
    // Create main embed
    const embed = new EmbedBuilder()
      .setTitle('🎵 This Week\'s Gigs in Brighton & Hove')
      .setDescription(this.createWeekSummaryDescription(weekRange, gigs.length, totalFound))
      .setColor(0x5865F2)
      .setTimestamp()
      .setFooter({ 
        text: `Found ${totalFound} total gigs • Thank you ${config.website.url}`,
        iconURL: 'https://cdn.discordapp.com/embed/avatars/0.png'
      });

    // Add fields for each date
    Object.keys(gigsByDate).forEach(dateKey => {
      const dateGigs = gigsByDate[dateKey];
      const fieldValue = this.formatGigsForDate(dateGigs);
      
      if (fieldValue.length <= this.maxFieldLength) {
        embed.addFields({
          name: `📅 ${dateGigs[0].dateString}`,
          value: fieldValue,
          inline: false
        });
      } else {
        // Split into multiple fields
        const parts = this.splitFieldValue(fieldValue);
        parts.forEach((part, index) => {
          const fieldName = index === 0 ? `📅 ${dateGigs[0].dateString}` : `📅 ${dateGigs[0].dateString} (cont.)`;
          embed.addFields({
            name: fieldName,
            value: part,
            inline: false
          });
        });
      }
    });
    
    return [embed];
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
      const artist = `**${gig.title}**`;
      const venue = gig.location;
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
    
    let description = `${weekText}\n${countText}`;
    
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
      const venue = gig.location;
      const title = gig.title;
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