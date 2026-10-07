const assert = require('node:assert/strict');
const { test } = require('node:test');
const GigParser = require('../src/gigParser');
const DiscordFormatter = require('../src/discordFormatter');

const parser = new GigParser();
const formatter = new DiscordFormatter();

test('decodes HTML entities before normalizing titles and venues', () => {
  const gig = parser.parseGigData(
    '2026-10-11',
    ' HI JINX PROMOTIONS PRESENTS&#x20;FREE ENTR&#89;&#42;&#42;\n',
    ' Hope &amp; Ruin&nbsp; ',
    'https://example.com/gig'
  );

  assert.equal(gig.title, 'HI JINX PROMOTIONS PRESENTS FREE ENTRY**');
  assert.equal(gig.location, 'Hope & Ruin');
  assert.equal(gig.link, 'https://example.com/gig');
  assert.equal(parser.parseGigData('2026-10-11', 'Peña & <Friends>', 'A & B').title,
    'Peña & <Friends>');
});

test('literal asterisks stay inside each bold title in weekly and daily embeds', () => {
  const gigs = [
    parser.parseGigData('2026-10-11', 'HI JINX PROMOTIONS PRESENTS FREE ENTRY**',
      'Daltons Brighton', 'https://example.com/free-entry'),
    parser.parseGigData('2026-10-11', 'Hed P.E. / Cold', 'Concorde 2'),
    parser.parseGigData('2026-10-11', 'Yoyomá Live Presents: LENNA BAHULE**',
      'Alphabet Brighton'),
  ];
  const expected = [
    '**HI JINX PROMOTIONS PRESENTS FREE ENTRY\\*\\*** at Daltons Brighton • [link](https://example.com/free-entry)',
    '**Hed P.E. / Cold** at Concorde 2',
    '**Yoyomá Live Presents: LENNA BAHULE\\*\\*** at Alphabet Brighton',
  ].join('\n');
  const data = {
    gigs,
    totalFound: gigs.length,
    weekRange: { start: '05 Oct', end: '11 Oct' },
    dateDescription: 'Sunday, October 11th',
  };

  assert.equal(formatter.formatGigsForDate(gigs), expected);
  assert.equal(formatter.formatWeeklyGigSummary(data)[1].toJSON().description, expected);
  assert.equal(formatter.formatDayGigSummary(data)[0].toJSON().fields[0].value, expected);
});

test('escapes Markdown in titles and venues, including existing backslashes', () => {
  const gig = parser.parseGigData('2026-10-11',
    'A *star* _band_ `live` ||secret|| \\*', 'The **Venue** [room](url)');
  const title = 'A \\*star\\* \\_band\\_ \\`live\\` \\|\\|secret\\|\\| \\\\\\*';
  const venue = 'The \\*\\*Venue\\*\\* \\[room](url)';

  assert.equal(formatter.formatGigsForDate([gig]), `**${title}** at ${venue}`);
  assert.equal(formatter.formatGigList([gig]),
    `**1.** Sunday, October 11th\n${venue}: ${title}`);
});

test('ordinary titles, accents, and ticket links retain their formatting', () => {
  const gig = parser.parseGigData('2026-10-11', 'Peña Flamenco + Support',
    'Hope & Ruin', 'https://example.com/gig?one=1&two=2');

  assert.equal(formatter.formatGigsForDate([gig]),
    '**Peña Flamenco + Support** at Hope & Ruin • [link](https://example.com/gig?one=1&two=2)');
});
