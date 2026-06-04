# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Node.js Discord bot that aggregates weekly gig listings from Brighton & Hove venue websites and posts formatted summaries to Discord channels. The bot fetches data from a single JSON API source, processes dates, and schedules automated posts.

## Development Commands

**Core Development:**
- `npm start` - Run the bot in production mode
- `npm run dev` - Run with auto-restart on file changes (uses Node.js --watch)
- `npm install` - Install dependencies

**Docker Commands:**
- `npm run docker:build` - Build Docker image
- `npm run docker:run` - Run Docker container with .env file
- `docker-compose up -d` - Start containerized bot in background
- `docker-compose logs -f` - View real-time logs
- `docker-compose down` - Stop and remove containers

**Testing the Bot:**
- `!gigs` - current week's gigs from today onward
- `!gigs today` - today's gigs only
- `!gigs monday` (or any weekday) - that day's gigs
- `!gigs 25th jan` / `!gigs 2026-01-25` - specific date
- Bot responds to DMs (without a `!gigs` prefix) with "Have you seen Dan Lester?" (easter egg)

## Architecture

**Class-Based Structure:**
- `BrightonHoveBot` (bot.js) - Main Discord bot controller with event handling
- `GigParser` (gigParser.js) - JSON API fetching and data processing
- `DiscordFormatter` (discordFormatter.js) - Message formatting and embed creation
- `DateUtils` (dateUtils.js) - Parses `!gigs` command date arguments (today, weekday names, specific dates)
- `config.js` - Environment variable validation and configuration management

**Data Source:**
- Single JSON API (endpoint defined in `src/config.js`)
- Data format: `{"gigs": [{"id", "act", "date", "venue", "ticket_link"}]}`
- Data is filtered by current week

**Key Features:**
- Simple JSON API data fetching with retry logic
- Standard YYYY-MM-DD date format parsing
- Timezone-aware cron scheduling (default: Mondays 12pm Europe/London)
- Rich Discord embeds with multiple embed support for large datasets
- Comprehensive error handling with graceful degradation

## Configuration

**Required Environment Variables:**
- `DISCORD_TOKEN` - Discord bot authentication token
- `DISCORD_CHANNEL_ID` - Target channel ID for automated posts

**Optional Configuration:**
- `SOURCE_BRIGHTONUNDERGROUND_API` - API endpoint override (default defined in `src/config.js`)
- `SCHEDULE_CRON` - Custom cron schedule (default: `0 12 * * 1`)
- `TZ` - Timezone setting (default: `Europe/London`)
- `DEBUG` - Enable debug logging (default: `false`)

Copy `.env.example` to `.env` and configure before running.

## Code Patterns

**Error Handling:**
- All network requests use try-catch with graceful fallbacks
- Process exits cleanly on startup configuration errors
- Graceful shutdown handling for SIGINT/SIGTERM signals

**Date Processing:**
- Uses Moment.js for date parsing and manipulation
- Processes standard YYYY-MM-DD format from API
- Week-based filtering from current date or start of week

**Discord Integration:**
- Rich embeds with proper color coding and formatting
- Handles message length limits with multiple embeds
- Command parsing in both channels and DMs
- Comprehensive permission handling (Send Messages, Embed Links, Read Message History)

## Development Notes

- Node.js 22.14+ required
- Uses CommonJS module syntax (`require` / `module.exports`)
- Docker containerization with non-root user for security
- Scheduled posting uses node-cron with timezone support
- Simple JSON API integration with retry logic
- Bot processes clean, structured data from single source