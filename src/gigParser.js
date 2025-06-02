const axios = require('axios');
const cheerio = require('cheerio');
const moment = require('moment');
const { config } = require('./config');

class GigParser {
  constructor() {
    this.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
  }

  async fetchWebsiteContent() {
    const maxRetries = 2;
    const timeout = 30000; // 30 seconds
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        if (config.debug && attempt > 0) {
          console.log(`Retrying website fetch (attempt ${attempt + 1}/${maxRetries + 1})...`);
        }
        
        const response = await axios.get(config.website.url, {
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
          console.log('Website fetch successful, content length:', response.data.length);
        }
        
        return response.data;
      } catch (error) {
        const isLastAttempt = attempt === maxRetries;
        
        if (config.debug) {
          console.log(`Website fetch attempt ${attempt + 1} failed:`, error.message);
        }
        
        if (isLastAttempt) {
          console.error('Error fetching website after retries:', error.message);
          throw new Error(`Failed to fetch website after ${maxRetries + 1} attempts: ${error.message}`);
        }
        
        // Wait before retrying (exponential backoff: 2 seconds, then 4 seconds)
        const delay = Math.pow(2, attempt + 1) * 1000;
        if (config.debug) {
          console.log(`Waiting ${delay}ms before retry...`);
        }
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }

  parseGigsFromHTML(html) {
    const $ = cheerio.load(html);
    const gigs = [];
    
    // Find the main table - look for tables with specific structure
    $('table').each((tableIndex, table) => {
      const $table = $(table);
      
      // Check if this table has the expected header structure
      const headers = [];
      $table.find('th').each((i, th) => {
        headers.push($(th).text().trim().toLowerCase());
      });
      
      // Look for tables with Date, Title, Location, Link columns
      const hasExpectedStructure = headers.includes('date') && 
                                   headers.includes('title') && 
                                   headers.includes('location') && 
                                   headers.includes('link');
      
      if (hasExpectedStructure || headers.length === 0) {
        // Parse table rows
        $table.find('tbody tr, tr').each((rowIndex, row) => {
          const $row = $(row);
          const cells = $row.find('td');
          
          if (cells.length >= 4) {
            const dateText = $(cells[0]).text().trim();
            const title = $(cells[1]).text().trim();
            const location = $(cells[2]).text().trim();
            const linkElement = $(cells[3]).find('a');
            const link = linkElement.length > 0 ? linkElement.attr('href') : '';
            
            // Skip empty rows or header rows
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
      console.log(`Parsed ${gigs.length} gigs from website`);
    }
    
    return gigs;
  }

  parseGigData(dateText, title, location, link) {
    try {
      // Always use moment to get current year - no hardcoding
      const currentYear = moment().year();
      let gigDate;
      
      // Try multiple date formats to be more robust
      const formats = [
        'DD MMM YYYY',
        'DD MMM',
        'D MMM YYYY', 
        'D MMM',
        'DD MMMM YYYY',
        'DD MMMM',
        'D MMMM YYYY',
        'D MMMM'
      ];
      
      // If date already includes year, use it as-is
      if (dateText.includes(currentYear.toString())) {
        gigDate = moment(dateText, formats, true);
      } else {
        // If no year specified, assume current year from moment
        gigDate = moment(`${dateText} ${currentYear}`, formats, true);
      }
      
      // If still invalid, try lenient parse 
      if (!gigDate.isValid()) {
        gigDate = moment(dateText);
        // Only adjust year if the parsed date is valid but wrong year
        if (gigDate.isValid() && gigDate.year() !== currentYear) {
          gigDate.year(currentYear);
        }
      }
      
      if (!gigDate.isValid()) {
        console.warn(`Could not parse date: ${dateText}`);
        return null;
      }
      
      return {
        date: gigDate,
        dateString: gigDate.format('dddd, MMMM Do'),
        title: title.replace(/\s+/g, ' ').trim(),
        location: location.replace(/\s+/g, ' ').trim(),
        link: link || '',
        rawDate: dateText,
      };
    } catch (error) {
      console.warn(`Error parsing gig data for "${title}":`, error.message);
      return null;
    }
  }

  filterCurrentWeekGigs(gigs) {
    const startOfWeek = moment().startOf('isoWeek');
    const endOfWeek = moment().endOf('isoWeek');
    
    const currentWeekGigs = gigs.filter(gig => {
      return gig.date.isBetween(startOfWeek, endOfWeek, 'day', '[]');
    });
    
    return currentWeekGigs.sort((a, b) => a.date.diff(b.date));
  }

  async getCurrentWeekGigs() {
    try {
      const html = await this.fetchWebsiteContent();
      const allGigs = this.parseGigsFromHTML(html);
      const currentWeekGigs = this.filterCurrentWeekGigs(allGigs);
      
      return {
        success: true,
        gigs: currentWeekGigs,
        totalFound: allGigs.length,
        weekRange: {
          start: moment().startOf('isoWeek').format('DD MMM'),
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