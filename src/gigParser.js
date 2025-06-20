const axios = require('axios');
const cheerio = require('cheerio');
const moment = require('moment');
const { config } = require('./config');

class GigParser {
  constructor() {
    this.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
  }

  async fetchRivalCultsHTML() {
    const maxRetries = 2;
    const timeout = 30000; // 30 seconds
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        if (config.debug && attempt > 0) {
          console.log(`Retrying Rivalcults fetch (attempt ${attempt + 1}/${maxRetries + 1})...`);
        }
        
        const response = await axios.get(config.sources.rivalCults.url, {
          headers: {
            'User-Agent': this.userAgent,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Accept-Encoding': 'gzip, deflate',
            'Connection': 'keep-alive',
          },
          timeout: timeout,
        });
        
        if (config.debug) {
          console.log('Rivalcults fetch successful, content length:', response.data.length);
        }
        
        return response.data;
      } catch (error) {
        const isLastAttempt = attempt === maxRetries;
        
        if (config.debug) {
          console.log(`Rivalcults fetch attempt ${attempt + 1} failed:`, error.message);
        }
        
        if (isLastAttempt) {
          console.error('Error fetching Rivalcults:', error.message);
          throw new Error(`Failed to fetch from Rivalcults after ${maxRetries + 1} attempts.`);
        }
        
        const delay = Math.pow(2, attempt + 1) * 1000;
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  async fetchBrightonGigsJSON() {
    try {
      const response = await axios.get(config.sources.brightonGigs.url, {
        headers: { 'User-Agent': this.userAgent },
        timeout: 10000,
      });
      if (config.debug) {
        console.log('BrightonGigs fetch successful.');
      }
      return response.data;
    } catch (error) {
      console.error('Error fetching from BrightonGigs:', error.message);
      // Fail gracefully
      return []; 
    }
  }

  parseRivalCultsGigs(html) {
    const $ = cheerio.load(html);
    const gigs = [];
    
    $('table').each((tableIndex, table) => {
      const $table = $(table);
      const headers = [];
      $table.find('th').each((i, th) => {
        headers.push($(th).text().trim().toLowerCase());
      });
      
      const hasExpectedStructure = headers.includes('date') && 
                                   headers.includes('title') && 
                                   headers.includes('location');
      
      if (hasExpectedStructure || headers.length === 0) {
        $table.find('tbody tr, tr').each((rowIndex, row) => {
          const $row = $(row);
          const cells = $row.find('td');
          
          if (cells.length >= 3) {
            const dateText = $(cells[0]).text().trim();
            const title = $(cells[1]).text().trim();
            const location = $(cells[2]).text().trim();
            const linkElement = $(cells[3])?.find('a');
            const link = linkElement?.length > 0 ? linkElement.attr('href') : '';
            
            if (dateText && title && location && dateText.toLowerCase() !== 'date') {
              const parsedGig = this.parseGigData(dateText, title, location, link);
              if (parsedGig) {
                gigs.push(parsedGig);
              }
            }
          }
        });
      }
    });
    
    if (config.debug) {
      console.log(`Parsed ${gigs.length} gigs from Rivalcults`);
    }
    
    return gigs;
  }

  parseBrightonGigs(jsonData) {
    if (!Array.isArray(jsonData)) {
        console.warn('BrightonGigs data is not an array.');
        return [];
    }

    const gigs = jsonData.map(item => {
        return this.parseGigData(item.date, item.title, item.venue, item.link);
    }).filter(gig => gig !== null);

    if (config.debug) {
        console.log(`Parsed ${gigs.length} gigs from BrightonGigs`);
    }

    return gigs;
  }

  mergeGigs(rivalcultsGigs, brightonGigsGigs) {
    const combinedGigs = [...rivalcultsGigs];
    const rivalcultsTitles = new Set(rivalcultsGigs.map(g => g.title.toLowerCase()));

    for (const bgGig of brightonGigsGigs) {
        if (!rivalcultsTitles.has(bgGig.title.toLowerCase())) {
            combinedGigs.push(bgGig);
        }
    }

    if (config.debug) {
        console.log(`Merged gigs: ${combinedGigs.length} total unique gigs.`);
    }

    return combinedGigs;
  }

  parseGigData(dateText, title, location, link) {
    try {
      const cleanedDateText = dateText
        .replace(/(\d+)(st|nd|rd|th)/i, "$1") 
        .split(' - ')[0] 
        .trim();

      const currentYear = moment().year();
      let gigDate;
      
      const formats = [
        'DD MMM YYYY', 'DD MMM', 'D MMM YYYY', 'D MMM',
        'DD MMMM YYYY', 'DD MMMM', 'D MMMM YYYY', 'D MMMM',
        'ddd, DD MMM YYYY',
        // Handle formats with commas after the month and full day names
        'dddd D MMMM, YYYY', 'ddd D MMMM, YYYY',
        'dddd DD MMMM, YYYY', 'ddd DD MMMM, YYYY',
        'D MMMM, YYYY', 'DD MMMM, YYYY'
      ];
      
      if (/\d{4}/.test(cleanedDateText)) {
        gigDate = moment(cleanedDateText, formats, true);
      } else {
        gigDate = moment(`${cleanedDateText} ${currentYear}`, formats, true);
      }
      
      if (!gigDate.isValid()) {
        gigDate = moment(cleanedDateText);
        if (gigDate.isValid() && gigDate.year() !== currentYear) {
          gigDate.year(currentYear);
        }
      }
      
      if (!gigDate.isValid()) {
        if (config.debug) console.warn(`Could not parse date: ${cleanedDateText}`);
        return null;
      }
      
      return {
        date: gigDate,
        dateString: gigDate.format('dddd, MMMM Do'),
        title: title.replace(/\s+/g, ' ').trim(),
        location: location.replace(/\s+/g, ' ').trim(),
        link: link || '',
        rawDate: cleanedDateText,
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

  async getCurrentWeekGigs(options = { fromToday: false }) {
    try {
      const [rivalcultsResult, brightonGigsResult] = await Promise.allSettled([
        this.fetchRivalCultsHTML(),
        this.fetchBrightonGigsJSON(),
      ]);

      let rivalcultsGigs = [];
      if (rivalcultsResult.status === 'fulfilled' && rivalcultsResult.value) {
        rivalcultsGigs = this.parseRivalCultsGigs(rivalcultsResult.value);
      } else if (rivalcultsResult.status === 'rejected') {
        console.error("Failed to process Rivalcults source:", rivalcultsResult.reason.message);
      }
      
      let brightonGigsGigs = [];
      if (brightonGigsResult.status === 'fulfilled' && brightonGigsResult.value) {
        brightonGigsGigs = this.parseBrightonGigs(brightonGigsResult.value);
      } else if (brightonGigsResult.status === 'rejected') {
        console.error("Failed to process BrightonGigs source:", brightonGigsResult.reason.message);
      }
      
      const allGigs = this.mergeGigs(rivalcultsGigs, brightonGigsGigs);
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
}

module.exports = GigParser; 