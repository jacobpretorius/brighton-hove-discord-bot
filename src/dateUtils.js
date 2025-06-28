const moment = require('moment');
const { config } = require('./config');

class DateUtils {
  static parseGigsCommandDate(args) {
    if (!args || args.length === 0) {
      // Default behavior - current week from today
      return {
        type: 'week',
        date: moment(),
        fromToday: true
      };
    }

    const dateString = args.join(' ').toLowerCase().trim();

    // Handle "today" command
    if (dateString === 'today') {
      return {
        type: 'day',
        date: moment(),
        description: 'today'
      };
    }

    // Handle current date formats like "2025-06-28", "28-06-2025", "5-13-25", "05-13-2025"
    const dateFormats = ['YYYY-MM-DD', 'DD-MM-YYYY', 'DD-MM-YY', 'D-MM-YY', 'DD-M-YY', 'D-M-YY'];
    for (const format of dateFormats) {
      const parsedDate = moment(dateString, format, true);
      if (parsedDate.isValid()) {
        return {
          type: 'day',
          date: parsedDate,
          description: parsedDate.format('dddd, MMMM Do')
        };
      }
    }

    // Handle day names (monday, tuesday, etc.)
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    if (dayNames.includes(dateString)) {
      const targetDate = this.getNextDayOfWeek(dateString);
      return {
        type: 'day',
        date: targetDate,
        description: targetDate.format('dddd, MMMM Do')
      };
    }

    // Handle date formats like "25th jan", "january 25th", "25 january", "jan 25"
    const dateParseFormats = [
      'Do MMM YYYY', 'Do MMM', 'Do MMMM YYYY', 'Do MMMM',
      'MMMM Do YYYY', 'MMMM Do', 'MMM Do YYYY', 'MMM Do',
      'DD MMM YYYY', 'DD MMM', 'DD MMMM YYYY', 'DD MMMM',
      'MMMM DD YYYY', 'MMMM DD', 'MMM DD YYYY', 'MMM DD',
      'D MMM YYYY', 'D MMM', 'D MMMM YYYY', 'D MMMM',
      'MMMM D YYYY', 'MMMM D', 'MMM D YYYY', 'MMM D'
    ];

    // Clean up ordinal indicators (st, nd, rd, th) for parsing
    const cleanedDateString = dateString.replace(/(\d+)(st|nd|rd|th)/gi, '$1');
    
    for (const format of dateParseFormats) {
      const parsedDate = moment(cleanedDateString, format, true);
      if (parsedDate.isValid()) {
        // If no year provided, assume current year
        if (!format.includes('YYYY') && parsedDate.year() !== moment().year()) {
          parsedDate.year(moment().year());
        }
        
        return {
          type: 'day',
          date: parsedDate,
          description: parsedDate.format('dddd, MMMM Do')
        };
      }
    }

    // If we can't parse it, return null to indicate invalid format
    return null;
  }

  static getNextDayOfWeek(dayName) {
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const targetDayIndex = dayNames.indexOf(dayName.toLowerCase());
    const today = moment();
    const currentDayIndex = today.day();

    let daysUntilTarget;
    if (targetDayIndex > currentDayIndex) {
      // Target day is later this week
      daysUntilTarget = targetDayIndex - currentDayIndex;
    } else if (targetDayIndex < currentDayIndex) {
      // Target day is next week
      daysUntilTarget = 7 - (currentDayIndex - targetDayIndex);
    } else {
      // Target day is today, so get next week's occurrence
      daysUntilTarget = 7;
    }

    return today.clone().add(daysUntilTarget, 'days');
  }

  static formatDateRange(startDate, endDate) {
    if (startDate.isSame(endDate, 'day')) {
      return startDate.format('dddd, MMMM Do');
    } else {
      return `${startDate.format('DD MMM')} - ${endDate.format('DD MMM')}`;
    }
  }

  static isToday(date) {
    return moment().isSame(date, 'day');
  }

  static isTomorrow(date) {
    return moment().add(1, 'day').isSame(date, 'day');
  }

  static getDayDescription(date) {
    if (this.isToday(date)) {
      return 'Today';
    } else if (this.isTomorrow(date)) {
      return 'Tomorrow';
    } else {
      return date.format('dddd, MMMM Do');
    }
  }
}

module.exports = DateUtils;