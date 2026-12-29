const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ClientApplication, Events, MessagePayload } = require('discord.js');
const BrightonHoveBot = require('../src/bot');
const GigParser = require('../src/gigParser');
const DiscordFormatter = require('../src/discordFormatter');

const parser = new GigParser();
const formatter = new DiscordFormatter();
const weekRange = { start: '28 Dec', end: '03 Jan' };

function getListings(message) {
  return message.components[1].items[0].components.map(component => component.content);
}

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

test('weekly and daily summaries show escaped titles without ticket links in the collapsed listings', () => {
  const gigs = [
    parser.parseGigData('2026-10-11', 'HI JINX PROMOTIONS PRESENTS FREE ENTRY**',
      'Daltons Brighton', 'https://example.com/free-entry'),
    parser.parseGigData('2026-10-11', 'Hed P.E. / Cold', 'Concorde 2'),
    parser.parseGigData('2026-10-11', 'Yoyomá Live Presents: LENNA BAHULE**',
      'Alphabet Brighton'),
  ];
  const expected = [
    '**📅 Sunday, October 11th**',
    '**HI JINX PROMOTIONS PRESENTS FREE ENTRY\\*\\*** at Daltons Brighton',
    '**Hed P.E. / Cold** at Concorde 2',
    '**Yoyomá Live Presents: LENNA BAHULE\\*\\*** at Alphabet Brighton',
  ].join('\n');
  const data = {
    gigs,
    totalFound: gigs.length,
    weekRange: { start: '05 Oct', end: '11 Oct' },
    dateDescription: 'Sunday, October 11th',
  };

  const [weekly] = formatter.formatWeeklyGigSummary(data);
  const [daily] = formatter.formatDayGigSummary(data);
  assert.deepEqual(weekly.components[0].content.split('\n'), [
    "🎵 This Week's Gigs in Brighton & Hove",
    '**Week of 05 Oct - 11 Oct**',
    'Found **3** gigs this week',
    'Source: [brightonunderground.com](https://brightonunderground.com/)',
  ]);
  assert.deepEqual(daily.components[0].content.split('\n'), [
    '🎵 Gigs in Brighton & Hove',
    '**Sunday, October 11th**',
    'Found **3** gigs for this day',
    'Source: [brightonunderground.com](https://brightonunderground.com/)',
  ]);
  for (const message of [weekly, daily]) {
    assert.equal(message.flags, 32768);
    assert.equal(message.components[1].type, 24);
    assert.equal(message.components[1].items[0].expanded, false);
    assert.deepEqual(getListings(message), [expected]);
  }
});

test('escapes Markdown in titles and venues, including existing backslashes', () => {
  const gig = parser.parseGigData('2026-10-11',
    'A *star* _band_ `live` ||secret|| \\*', 'The **Venue** [room](url)');
  const title = 'A \\*star\\* \\_band\\_ \\`live\\` \\|\\|secret\\|\\| \\\\\\*';
  const venue = 'The \\*\\*Venue\\*\\* \\[room](url)';

  assert.equal(formatter.formatGig(gig), `**${title}** at ${venue}`);
  assert.equal(formatter.formatGigList([gig]),
    `**1.** Sunday, October 11th\n${venue}: ${title}`);
});

test('ordinary titles and accents retain their formatting', () => {
  const gig = parser.parseGigData('2026-10-11', 'Peña Flamenco + Support',
    'Hope & Ruin', 'https://example.com/gig?one=1&two=2');

  assert.equal(formatter.formatGig(gig), '**Peña Flamenco + Support** at Hope & Ruin');
});

test('weekly continuation messages keep whole days in order and show their date range', () => {
  const gigs = [
    ['2026-12-28', 'Monday', 1450],
    ['2026-12-29', 'Tuesday', 1450],
    ['2026-12-30', 'Wednesday', 1200],
    ['2027-01-03', 'Sunday', 1200],
  ].map(([date, title, length]) => parser.parseGigData(date, `${title} ${'x'.repeat(length)}`, 'Venue'));
  const messages = formatter.formatWeeklyGigSummary({ gigs: gigs.toReversed(), weekRange });

  assert.equal(messages.length, 2);
  assert.equal(messages[1].components[0].content, '**Wed - Sun**');
  assert.deepEqual(getListings(messages[0]).map(text => text.split('\n')[0]),
    ['**📅 Monday, December 28th**', '**📅 Tuesday, December 29th**']);
  assert.deepEqual(getListings(messages[1]).map(text => text.split('\n')[0]),
    ['**📅 Wednesday, December 30th**', '**📅 Sunday, January 3rd**']);
});

test('a crowded day splits between gigs and reports overflow after three messages', () => {
  const gigs = Array.from({ length: 8 }, (_, i) =>
    parser.parseGigData('2026-12-28', `Artist ${i} ${'x'.repeat(1650)}`, 'Venue'));
  const messages = formatter.formatWeeklyGigSummary({ gigs, weekRange });

  assert.equal(messages.length, 3);
  assert.match(messages[0].components[0].content, /Some listings were omitted/);
  assert.deepEqual(messages.slice(1).map(message => message.components[0].content), ['**Mon**', '**Mon**']);
  for (const [index, message] of messages.entries()) {
    const [listings] = getListings(message);
    const length = message.components[0].content.length + message.components[1].items[0].label.length + listings.length;
    assert.ok(length <= 4000);
    assert.deepEqual(listings.match(/Artist \d/g), [`Artist ${2 * index}`, `Artist ${2 * index + 1}`]);
  }
});

test('bare !gigs edits its loading reply and the weekly job sends the same component messages', async (t) => {
  const bot = new BrightonHoveBot();
  t.after(() => bot.client.destroy());
  t.mock.method(console, 'log', () => {});
  const patch = t.mock.method(bot.client.rest, 'patch', async () => {});
  const channel = { client: bot.client, send: t.mock.fn(async () => {}) };
  t.mock.method(bot.client.channels, 'fetch', async () => channel);

  const gigs = ['2026-12-28', '2026-12-29'].map(date =>
    parser.parseGigData(date, 'A'.repeat(2200), 'Venue', 'https://example.com/tickets'));
  const data = { success: true, gigs, weekRange };
  const fetchForCommand = t.mock.method(bot.gigParser, 'getGigsByDate', async () => data);
  t.mock.method(bot.gigParser, 'getCurrentWeekGigs', async () => data);

  const reply = t.mock.fn(async () => ({ channelId: '123', id: '456' }));
  await bot.handleGigsCommand({ content: '!gigs', reply, channel });
  await bot.postWeeklyGigs();

  assert.equal(reply.mock.callCount(), 1);
  assert.equal(fetchForCommand.mock.calls[0].arguments[0].fromToday, true);
  assert.equal(patch.mock.callCount(), 1);
  assert.equal(channel.send.mock.callCount(), 3);
  const [commandContinuation, scheduledFirst, scheduledContinuation] = channel.send.mock.calls
    .map(({ arguments: [options] }) => MessagePayload.create(channel, options).resolveBody().body);
  const [route, { body }] = patch.mock.calls[0].arguments;
  assert.equal(route, '/channels/123/messages/456');
  assert.equal(body.content, null);
  assert.equal(body.flags, scheduledFirst.flags);
  assert.deepEqual(body.components, scheduledFirst.components);
  assert.deepEqual(commandContinuation.components, scheduledContinuation.components);
  assert.doesNotMatch(JSON.stringify(scheduledFirst), /example\.com\/tickets/);
});

test('the ready event registers just /gigs as a global command with an optional date', async (t) => {
  const bot = new BrightonHoveBot();
  t.after(() => bot.client.destroy());
  t.mock.method(console, 'log', () => {});
  t.mock.method(bot, 'setupScheduledPosting', () => {});
  bot.client.user = { tag: 'TestBot' };
  bot.client.application = new ClientApplication(bot.client, { id: '123' });
  const post = t.mock.method(bot.client.rest, 'post', async (_route, { body }) => ({ id: '456', ...body }));

  await bot.client.rawListeners(Events.ClientReady)[0]();

  assert.equal(post.mock.callCount(), 1);
  const [route, { body }] = post.mock.calls[0].arguments;
  assert.equal(route, '/applications/123/commands');
  assert.equal(body.name, 'gigs');
  assert.deepEqual(body.contexts, [0, 1]);
  assert.equal(body.options[0].name, 'date');
  assert.notEqual(body.options[0].required, true);
});

test('/gigs defers before fetching and edits its reply with the collapsed listings', async (t) => {
  const bot = new BrightonHoveBot();
  t.after(() => bot.client.destroy());
  const deferReply = t.mock.fn(async () => {});
  const editReply = t.mock.fn(async () => {});
  const followUp = t.mock.fn(async () => {});
  const gigs = ['First', 'Second'].map(title =>
    parser.parseGigData('2027-01-11', `${title} ${'A'.repeat(2200)}`, 'Venue'));
  t.mock.method(bot.gigParser, 'getGigsByDate', async (filter) => {
    assert.equal(deferReply.mock.callCount(), 1);
    assert.equal(filter.date.format('YYYY-MM-DD'), '2027-01-11');
    return { success: true, gigs, dateDescription: filter.description };
  });
  const [handleInteraction] = bot.client.listeners(Events.InteractionCreate);
  await handleInteraction({
    isChatInputCommand: () => true,
    commandName: 'gigs',
    options: { getString: () => '11 Jan 2027' },
    deferReply, editReply, followUp,
  });

  assert.equal(editReply.mock.callCount(), 1);
  assert.equal(followUp.mock.callCount(), 1);
  const [first] = editReply.mock.calls[0].arguments;
  const [second] = followUp.mock.calls[0].arguments;
  assert.equal(first.flags, 32768);
  assert.match(first.components[0].content, /Monday, January 11th/);
  assert.match(getListings(first)[0], /First/);
  assert.match(getListings(second)[0], /Second/);
});
