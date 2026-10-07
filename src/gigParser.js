const axios = require('axios');
const moment = require('moment');
const { decodeHTML } = require('entities');
const { config } = require('./config');

class GigParser {
  constructor() {
    this.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
  }

  async fetchBrightonUndergroundGigs() {
    const maxRetries = 2;
    const timeout = 10000; // 10 seconds
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        if (config.debug && attempt > 0) {
          console.log(`Retrying Brighton Underground fetch (attempt ${attempt + 1}/${maxRetries + 1})...`);
        }
        
        const response = await axios.get(config.sources.brightonUnderground.url, {
          headers: { 'User-Agent': this.userAgent },
          timeout: timeout,
        });
        
        if (config.debug) {
          console.log('Brighton Underground fetch successful, gigs found:', response.data.gigs?.length || 0);
        }
        
        return response.data;
      } catch (error) {
        const isLastAttempt = attempt === maxRetries;
        
        if (config.debug) {
          console.log(`Brighton Underground fetch attempt ${attempt + 1} failed:`, error.message);
        }
        
        if (isLastAttempt) {
          console.error('Error fetching Brighton Underground:', error.message);
          throw new Error(`Failed to fetch from Brighton Underground after ${maxRetries + 1} attempts.`);
        }
        
        const delay = Math.pow(2, attempt + 1) * 1000;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  parseBrightonUndergroundGigs(jsonData) {
    if (!jsonData || !Array.isArray(jsonData.gigs)) {
      console.warn('Brighton Underground data is not in expected format.');
      return [];
    }

    const gigs = jsonData.gigs.map(item => {
      return this.parseGigData(item.date, item.act, item.venue, item.ticket_link);
    }).filter(gig => gig !== null);

    if (config.debug) {
      console.log(`Parsed ${gigs.length} gigs from Brighton Underground`);
    }

    return gigs;
  }

  parseGigData(dateString, title, location, link) {
    try {
      // The new API provides dates in YYYY-MM-DD format
      const gigDate = moment(dateString, 'YYYY-MM-DD', true);
      
      if (!gigDate.isValid()) {
        if (config.debug) console.warn(`Could not parse date: ${dateString}`);
        return null;
      }
      
      return {
        date: gigDate,
        dateString: gigDate.format('dddd, MMMM Do'),
        title: decodeHTML(title).replace(/\s+/g, ' ').trim(),
        location: decodeHTML(location).replace(/\s+/g, ' ').trim(),
        link: link || '',
        rawDate: dateString,
      };
    } catch (error) {
      if (config.debug) console.warn(`Error parsing gig data for "${title}":`, error.message);
      return null;
    }
  }

  filterCurrentWeekGigs(gigs, fromToday = false) {
    const startDate = fromToday ? moment().startOf('day') : moment().startOf('isoWeek');
    const endOfWeek = moment().endOf('isoWeek');
    
    const currentWeekGigs = gigs.filter(gig => {
      return gig.date.isBetween(startDate, endOfWeek, 'day', '[]');
    });
    
    return currentWeekGigs.sort((a, b) => a.date.diff(b.date));
  }

  filterGigsByDate(gigs, dateFilter) {
    if (dateFilter.type === 'week') {
      return this.filterCurrentWeekGigs(gigs, dateFilter.fromToday);
    } else if (dateFilter.type === 'day') {
      // Filter gigs for specific day
      const targetDate = dateFilter.date;
      const dayGigs = gigs.filter(gig => {
        return gig.date.isSame(targetDate, 'day');
      });
      
      return dayGigs.sort((a, b) => a.date.diff(b.date));
    }
    
    return [];
  }

  async getCurrentWeekGigs(options = { fromToday: false }) {
    try {
      const jsonData = await this.fetchBrightonUndergroundGigs();
      const allGigs = this.parseBrightonUndergroundGigs(jsonData);
      const currentWeekGigs = this.filterCurrentWeekGigs(allGigs, options.fromToday);
      
      const weekRangeStart = options.fromToday ? moment() : moment().startOf('isoWeek');

      return {
        success: true,
        gigs: currentWeekGigs,
        totalFound: allGigs.length,
        weekRange: {
          start: weekRangeStart.format('DD MMM'),
          end: moment().endOf('isoWeek').format('DD MMM'),
        },
      };
    } catch (error) {
      console.error('Error getting current week gigs:', error);
      return {
        success: false,
        error: error.message,
        gigs: [],
      };
    }
  }

  async getGigsByDate(dateFilter) {
    try {
      const jsonData = await this.fetchBrightonUndergroundGigs();
      const allGigs = this.parseBrightonUndergroundGigs(jsonData);
      const filteredGigs = this.filterGigsByDate(allGigs, dateFilter);
      
      if (dateFilter.type === 'week') {
        const weekRangeStart = dateFilter.fromToday ? moment() : moment().startOf('isoWeek');
        return {
          success: true,
          gigs: filteredGigs,
          totalFound: allGigs.length,
          weekRange: {
            start: weekRangeStart.format('DD MMM'),
            end: moment().endOf('isoWeek').format('DD MMM'),
          },
        };
      } else {
        // For day filtering
        return {
          success: true,
          gigs: filteredGigs,
          totalFound: allGigs.length,
          targetDate: dateFilter.date,
          dateDescription: dateFilter.description,
        };
      }
    } catch (error) {
      console.error('Error getting gigs by date:', error);
      return {
        success: false,
        error: error.message,
        gigs: [],
      };
    }
  }
}

module.exports = GigParser;
