const { ComponentType, EmbedBuilder, MessageFlags, escapeMarkdown } = require('discord.js');
const moment = require('moment');

const COLLAPSIBLE_COMPONENT = 24; // Discord API component type, supported through raw JSON.
const MAX_MESSAGE_LENGTH = 4000;
const EXPAND_LABEL = 'Show gigs';
const GIG_SOURCE = 'Source: [brightonunderground.com](https://brightonunderground.com/)';

class DiscordFormatter {
  formatWeeklyGigSummary({ gigs, weekRange }) {
    const title = "🎵 This Week's Gigs in Brighton & Hove";
    const count = `Found ${gigs.length} ${gigs.length === 1 ? 'gig' : 'gigs'} this week`;
    const heading = `${title}\n**Week of ${weekRange.start} - ${weekRange.end}**\n${count}\n${GIG_SOURCE}`;
    return this.formatGigMessages(heading, gigs);
  }

  formatDayGigSummary({ gigs, dateDescription }) {
    const title = '🎵 Gigs in Brighton & Hove';
    const day = dateDescription === 'today' ? 'Today' : dateDescription;
    const count = `Found ${gigs.length} ${gigs.length === 1 ? 'gig' : 'gigs'} for this day`;
    const heading = `${title}\n**${day}**\n${count}\n${GIG_SOURCE}`;
    return this.formatGigMessages(heading, gigs);
  }

  formatGigMessages(heading, gigs) {
    const groups = this.groupGigsByDate(gigs);
    const days = Object.keys(groups).sort().map(date => {
      const dayGigs = groups[date];
      return {
        date: dayGigs[0].date,
        heading: `**📅 ${dayGigs[0].dateString}**`,
        gigs: dayGigs,
      };
    });

    return this.paginateGigs(heading, days).map(({ sections }, index) => {
      const components = [{
        type: ComponentType.TextDisplay,
        content: index === 0 ? heading : this.formatPageDateRange(sections),
      }];

      if (sections.length) {
        components.push({
          type: COLLAPSIBLE_COMPONENT,
          items: [{
            label: EXPAND_LABEL,
            expanded: false,
            components: sections.map(({ heading, lines }) => ({
              type: ComponentType.TextDisplay,
              content: [heading, ...lines].join('\n'),
            })),
          }],
        });
      }

      return { flags: MessageFlags.IsComponentsV2, components, allowedMentions: { parse: [] } };
    });
  }

  paginateGigs(heading, days) {
    const dayNameLength = days.reduce((max, day) => Math.max(max, day.date.format('ddd').length), 0);
    const continuationHeadingLength = '** - **'.length + 2 * dayNameLength;
    const continuationBudget = MAX_MESSAGE_LENGTH - continuationHeadingLength - EXPAND_LABEL.length;
    const pages = [{ sections: [], remaining: MAX_MESSAGE_LENGTH - heading.length - EXPAND_LABEL.length }];
    let page = pages[0];

    const startPage = () => {
      page = { sections: [], remaining: continuationBudget };
      pages.push(page);
    };

    for (const day of days) {
      const maxLineLength = continuationBudget - day.heading.length - 1;
      const lines = day.gigs.flatMap(gig => this.formatGigLines(gig, maxLineLength));
      const dayLength = lines.reduce((length, line) => length + line.length + 1, day.heading.length);
      // Move a whole day to the next page when it fits there.
      if (page.sections.length && dayLength > page.remaining && dayLength <= continuationBudget) {
        startPage();
      }

      let section;
      for (const line of lines) {
        const rowLength = line.length + 1;
        if ((section ? 0 : day.heading.length) + rowLength > page.remaining) {
          startPage();
          section = undefined;
        }

        if (!section) {
          section = { date: day.date, heading: day.heading, lines: [] };
          page.sections.push(section);
          page.remaining -= section.heading.length;
        }

        section.lines.push(line);
        page.remaining -= rowLength;
      }
    }

    return pages;
  }

  formatPageDateRange(sections) {
    const firstDate = sections[0].date;
    const lastDate = sections.at(-1).date;
    return firstDate.isSame(lastDate, 'day')
      ? `**${firstDate.format('ddd')}**`
      : `**${firstDate.format('ddd')} - ${lastDate.format('ddd')}**`;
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

  formatGigLines(gig, maxLength) {
    const artist = escapeMarkdown(gig.title, {
      maskedLink: true, heading: true, bulletedList: true, numberedList: true,
    }).replace(/^(>{1,3}|-#)(?= )/, '\\$1');
    const venue = escapeMarkdown(gig.location, { maskedLink: true });
    const listing = `${artist} • ${venue}`;
    const ticketLink = this.formatTicketLink(gig.link);
    const tickets = ticketLink.length <= maxLength ? ticketLink : '';
    const ticketSuffix = tickets ? ` - ${tickets}` : '';
    const row = `${listing}${ticketSuffix}`;
    if (row.length <= maxLength) return [row];

    const lines = [];
    let line = '';
    // Keep Unicode code points and Markdown escape pairs intact at a page break.
    for (const [token] of listing.matchAll(/\\.|./gsu)) {
      if (line.length + token.length > maxLength) {
        lines.push(line);
        line = '';
      }
      line += token;
    }
    if (line.length + ticketSuffix.length <= maxLength) {
      lines.push(`${line}${ticketSuffix}`);
    } else {
      lines.push(line, tickets);
    }
    return lines;
  }

  formatTicketLink(link) {
    const url = URL.parse(link);
    if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return '';

    const ticketUrl = url.href.replaceAll('(', '%28').replaceAll(')', '%29');
    return `[tickets](${ticketUrl})`;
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
}

module.exports = DiscordFormatter;
