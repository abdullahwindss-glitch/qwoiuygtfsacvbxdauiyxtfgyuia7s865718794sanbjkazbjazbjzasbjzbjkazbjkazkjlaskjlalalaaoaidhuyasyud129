# Overview

This is a cat-themed Discord bot that integrates with Groq's AI service to provide an intelligent assistant called "Jarvis". The bot features emoji reaction tracking, command processing with a customizable prefix, and AI-powered responses through the Groq LLaMA model. The application is designed as a single-file Node.js application with a playful cat personality reflected in its messaging and error handling.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Bot Framework
- **Discord.js v14**: Primary framework for Discord API integration
- **Single-file architecture**: All functionality contained in `index.js` for simplicity
- **Event-driven design**: Uses Discord.js event system for message handling and reactions

## AI Integration
- **Groq SDK**: Integrates with Groq's AI service using the LLaMA 3.1 8B Instant model
- **Conversational AI**: Jarvis assistant with system prompt defining helpful, concise responses
- **Error handling**: Graceful fallbacks with cat-themed error messages

## Bot Capabilities
- **Command processing**: Prefix-based command system (default: '$')
- **Emoji tracking**: In-memory Map storage for tracking emoji reaction trains per user
- **Permission handling**: Bot configured for comprehensive Discord permissions including messages, reactions, and member data
- **Cat-themed messaging**: Consistent branding with cat emoji and themed response formatting

## Configuration Management
- **Environment variables**: Uses dotenv for configuration management
- **Flexible prefix**: Configurable command prefix through environment variables
- **API key management**: Secure handling of Groq API credentials

## Memory Management
- **In-memory state**: Emoji trains stored in JavaScript Map for session-based persistence
- **No database**: Simple state management without external data persistence
- **Stateless design**: Bot state resets on restart, suitable for lightweight deployment

# External Dependencies

## Core Services
- **Discord API**: Primary platform integration through discord.js library
- **Groq AI Service**: LLaMA 3.1 8B Instant model for intelligent responses
- **Node.js Runtime**: JavaScript execution environment

## NPM Packages
- **discord.js**: Discord bot framework and API wrapper
- **groq-sdk**: Official Groq AI service SDK
- **dotenv**: Environment variable management

## Environment Requirements
- **GROQ_API_KEY**: Required API key for Groq AI service
- **PREFIX**: Optional bot command prefix (defaults to '$')
- **Discord Bot Token**: Required for Discord API authentication (standard Discord bot setup)