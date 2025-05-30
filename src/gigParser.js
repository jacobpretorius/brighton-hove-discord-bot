const axios = require('axios');
const cheerio = require('cheerio');
const moment = require('moment');
const { config } = require('./config');

class GigParser {
  constructor() {
    this.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
  }

  async fetchWebsiteContent() {
    try {
      const response = await axios.get(config.website.url, {
        headers: {
          'User-Agent': this.userAgent,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
          'Accept-Encoding': 'gzip, deflate',
          'Connection': 'keep-alive',
        },
        timeout: 10000,
      });
      
      if (config.debug) {
        console.log('Website fetch successful, content length:', response.data.length);
      }
      
      return response.data;
    } catch (error) {
      console.error('Error fetching website:', error.message);
      throw new Error(`Failed to fetch website: ${error.message}`);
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
      // Parse the date - handle formats like "27 May", "27 May 2024", etc.
      const currentYear = moment().year();
      let gigDate;
      
      if (dateText.includes(currentYear.toString())) {
        gigDate = moment(dateText, 'DD MMM YYYY');
      } else {
        // Assume current year if not specified
        gigDate = moment(`${dateText} ${currentYear}`, 'DD MMM YYYY');
        
        // If the date is in the past, assume it's next year
        if (gigDate.isBefore(moment(), 'day')) {
          gigDate = moment(`${dateText} ${currentYear + 1}`, 'DD MMM YYYY');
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
    const startOfWeek = moment().startOf('week');
    const endOfWeek = moment().endOf('week');
    
    const currentWeekGigs = gigs.filter(gig => {
      return gig.date.isBetween(startOfWeek, endOfWeek, 'day', '[]');
    });
    
    // Sort by date
    currentWeekGigs.sort((a, b) => a.date.diff(b.date));
    
    if (config.debug) {
      console.log(`Filtered to ${currentWeekGigs.length} gigs for current week`);
      console.log(`Week range: ${startOfWeek.format('DD MMM')} - ${endOfWeek.format('DD MMM')}`);
    }
    
    return currentWeekGigs;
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
          start: moment().startOf('week').format('DD MMM'),
          end: moment().endOf('week').format('DD MMM'),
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