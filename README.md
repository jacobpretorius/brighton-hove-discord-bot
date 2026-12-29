# Brighton & Hove Discord Gigs Bot

A Discord bot that automatically scans a collection website for gigs across multiple venues in Brighton & Hove and posts weekly summaries to a Discord channel.

## Features

- 🎵 **Weekly Gig Summaries**: Automatically posts formatted summaries every Monday at midday
- 📅 **Smart Date Parsing**: Handles `YYYY-MM-DD` dates from the API and flexible `!gigs` command date arguments
- 🐳 **Docker Ready**: Fully containerized with Docker and docker-compose support
- ⏰ **Configurable Scheduling**: Customizable cron-based posting schedule
- 🔌 **JSON API Source**: Pulls structured gig data from a configurable JSON endpoint

## Setup

### Prerequisites

- Node.js LTS
- A Discord bot token
- A Discord server and channel ID where the bot will post

### 1. Discord Bot Setup

1. Go to the [Discord Developer Portal](https://discord.com/developers/applications)
2. Create a new application and bot
3. Copy the bot token
4. Invite the bot to your server with the following permissions (83968):
   - Send Messages
   - Embed Links
   - Read Message History

https://discord.com/api/oauth2/authorize?client_id=1377998701431099392&permissions=83968&scope=applications.commands%20bot

### 2. Installation

#### Option A: Docker (Recommended)

```bash
# Clone the repository
git clone <your-repo-url>
cd brighton-hove-discord-bot

# Copy environment file and configure
cp .env.example .env
# Edit .env with your configuration (see Configuration section)

# Build and run with docker-compose
docker-compose up -d

# View logs
docker-compose logs -f
```

#### Option B: Direct Node.js

```bash
# Clone the repository
git clone <your-repo-url>
cd brighton-hove-discord-bot

# Install dependencies
npm install

# Copy environment file and configure
cp .env.example .env
# Edit .env with your configuration

# Start the bot
npm start

# Or for development with auto-restart
npm run dev
```

### 3. Configuration

Edit your `.env` file with the following required variables:

```env
# Discord Bot Configuration
DISCORD_TOKEN=your_discord_bot_token_here
DISCORD_CHANNEL_ID=your_channel_id_here

# Optional Discord webhook for the daily 9 a.m. Krillion reminder
KRILLION_WEBHOOK_URL=
# Optional: override ID of Krillion's /launch command (default 1552540741631352883)
# KRILLION_LAUNCH_COMMAND_ID=

# Optional: Scheduling Configuration (cron format)
SCHEDULE_CRON=0 12 * * 1  # Every Monday at 12:00 PM
TZ=Europe/London

# Optional: Enable debug logging
DEBUG=false
```

## Configuration Details

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DISCORD_TOKEN` | Yes | - | Your Discord bot token |
| `DISCORD_CHANNEL_ID` | Yes | - | Channel ID where gigs will be posted |
| `KRILLION_WEBHOOK_URL` | No | - | Discord webhook URL for the daily 9 a.m. Krillion reminder. Docker Compose uses Europe/London. |
| `KRILLION_LAUNCH_COMMAND_ID` | No | `1552540741631352883` | ID of Krillion's `/launch` command, used to make `/launch` clickable in the reminder. Update it if the command is re-registered. |
| `SOURCE_BRIGHTONUNDERGROUND_API` | No | None | Gig source API endpoint |
| `SCHEDULE_CRON` | No | `0 12 * * 1` | Cron schedule for automatic posts |
| `TZ` | No | Europe/London | Timezone for scheduling |
| `DEBUG` | No | false | Enable debug logging |

### Cron Schedule Examples

- `0 12 * * 1` - Every Monday at 12:00 PM
- `0 9 * * 1` - Every Monday at 9:00 AM  
- `0 12 * * 0` - Every Sunday at 12:00 PM
- `0 18 * * 5` - Every Friday at 6:00 PM

## Expected API Format

The bot consumes JSON from `SOURCE_BRIGHTONUNDERGROUND_API` in the following shape:

```json
{
  "gigs": [
    {
      "id": 123,
      "act": "Artist Name, Support Acts",
      "date": "2026-05-27",
      "venue": "Venue Name",
      "ticket_link": "https://example.com/tickets/123"
    }
  ]
}
```

Dates are parsed strictly as `YYYY-MM-DD`.

## Commands

The bot registers `/gigs` globally on startup. Run `/gigs` for the rest of this week or use the optional `date` field with the same formats as `!gigs`.

- `!gigs` — gigs for the rest of this week (from today)
- `!gigs today` — today's gigs
- `!gigs monday` (or any weekday) — that day's gigs
- `!gigs 25th jan` / `!gigs 2026-01-25` — specific date

## Docker Usage

### Building the Image

```bash
docker build -t brighton-hove-bot .
```

### Running with Docker

```bash
docker run --env-file .env brighton-hove-bot
```

### Using Docker Compose

```bash
# Start the bot
docker-compose up -d

# View logs
docker-compose logs -f brighton-hove-bot

# Stop the bot
docker-compose down

# Rebuild and restart
docker-compose up -d --build
```

## Development

### Project Structure

```
src/
├── index.js            # Main entry point
├── config.js           # Configuration management
├── bot.js              # Discord bot class
├── gigParser.js        # JSON API fetching and gig parsing
├── dateUtils.js        # !gigs command date parsing helpers
└── discordFormatter.js # Message formatting
```

### Running in Development

```bash
# Install dependencies
npm install

# Run with auto-restart on file changes
npm run dev

# Run normally
npm start
```

### Adding New Features

1. **New parsing logic**: Modify `src/gigParser.js`
2. **New Discord formatting**: Modify `src/discordFormatter.js`
3. **New commands or date arguments**: Update `src/bot.js` and `src/dateUtils.js`
4. **Configuration**: Add to `src/config.js` and `.env.example`

## Troubleshooting

### Common Issues

1. **Bot not responding**: Check token and permissions
2. **No gigs found**: Verify the API endpoint is reachable and returns the expected JSON shape
3. **Scheduling not working**: Check cron format and timezone
4. **Docker issues**: Ensure `.env` file exists and has correct permissions

### Debug Mode

Enable debug logging by setting `DEBUG=true` in your `.env` file:

```env
DEBUG=true
```

This will show additional information about:
- API fetching and retries
- Gig parsing
- Command execution
- Scheduling

### Logs

View logs in different ways:

```bash
# Docker Compose
docker-compose logs -f

# Direct Docker
docker logs -f brighton-hove-discord-bot

# Direct Node.js
# Logs output to console
```
