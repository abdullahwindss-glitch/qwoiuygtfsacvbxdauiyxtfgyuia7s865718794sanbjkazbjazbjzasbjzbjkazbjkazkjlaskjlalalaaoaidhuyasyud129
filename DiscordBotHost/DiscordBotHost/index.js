require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Events, ChannelType, PermissionsBitField, EmbedBuilder } = require('discord.js-selfbot-v13');
const Groq = require('groq-sdk').default;

const PREFIX = process.env.PREFIX || '$';
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// Track emoji-react trains: userId -> emoji string (unicode or custom mention)
const emojiTrains = new Map();

// Track deleted messages for snipe command (last 25 per channel)
const deletedMessages = new Map();

const client = new Client();

// --- Cat helpers ---
const catSay = (text) => `\`😺 ${text}\``;
const catError = (text) => `\`🙀 ${text}\``;
const catInfo = (text) => `\`🐾 ${text}\``;

// --- Groq (Jarvis) ---
async function askJarvis(prompt) {
  try {
    const res = await groq.chat.completions.create({
      model: "llama-3.1-8b-instant",
      messages: [
        { role: "system", content: "You are Jarvis, a helpful, concise AI assistant inside a cat-themed Discord bot. Keep answers short and useful." },
        { role: "user", content: prompt }
      ],
      temperature: 0.5,
      max_tokens: 400
    });
    return res.choices?.[0]?.message?.content?.trim() || "…";
  } catch (e) {
    console.error(e);
    return "I had a hairball handling that request. Try again!";
  }
}

// --- Utilities ---
function parseArgs(content) {
  // split by spaces, but keep quoted segments
  const regex = /[^\s"""]+|"([^"]*)"|"([^"]*)"/g;
  const out = [];
  let match;
  while ((match = regex.exec(content)) !== null) {
    out.push(match[1] ?? match[2] ?? match[0]);
  }
  return out;
}

function extractUserId(mention) {
  const m = mention?.match(/^<@!?(\d+)>$/);
  return m ? m[1] : null;
}

function isCustomEmoji(str) {
  return /<a?:\w+:\d+>/.test(str);
}

function findGuildEmojiByName(guild, name) {
  if (!guild) return null;
  name = name.replace(/:/g, '').toLowerCase();
  return guild.emojis.cache.find(e => e.name?.toLowerCase() === name) || null;
}

// Attempt to get the earliest-joined human member (best-effort; depends on cache)
async function getEarliestJoinedMember(guild) {
  await guild.members.fetch(); // populate cache (requires proper intents)
  const members = guild.members.cache.filter(m => !m.user.bot);
  if (members.size === 0) return null;
  return members.sort((a, b) => (a.joinedTimestamp ?? Infinity) - (b.joinedTimestamp ?? Infinity)).first();
}

// Oldest text channel by creation time
function getOldestTextChannel(guild) {
  const textChannels = guild.channels.cache
    .filter(ch => ch.type === ChannelType.GuildText || ch.type === ChannelType.GuildAnnouncement);
  if (textChannels.size === 0) return null;
  return textChannels.sort((a, b) => a.createdTimestamp - b.createdTimestamp).first();
}

// --- Command handlers ---
async function handleDm(message, args) {
  if (args.length < 2) return message.reply(catError(`usage: ${PREFIX}dm @user <message>`));
  const userId = extractUserId(args[0]);
  if (!userId) return message.reply(catError("please mention a valid user: @someone"));
  const target = await message.client.users.fetch(userId).catch(() => null);
  if (!target) return message.reply(catError("couldn't find that user."));
  const text = args.slice(1).join(' ').trim();
  if (!text) return message.reply(catError("your DM message is empty!"));

  try {
    await target.send(`😺 *A secret cat whisper from* **${message.author.tag}**:\n${text}`);
    return message.reply(catSay(`sent a cozy DM to ${target.tag}.`));
  } catch (e) {
    console.error(e);
    return message.reply(catError("i couldn't DM them (they might have DMs closed)."));
  }
}

async function handleEmoji(message, args) {
  if (args.length < 2) return message.reply(catError(`usage: ${PREFIX}emoji @user <emoji>`));
  const userId = extractUserId(args[0]);
  if (!userId) return message.reply(catError("please mention a valid user: @someone"));

  let emojiInput = args.slice(1).join(' ').trim();

  // Accept custom emoji mention like <:name:id> or <a:name:id>
  if (isCustomEmoji(emojiInput)) {
    emojiTrains.set(userId, emojiInput);
    return message.reply(catSay(`i'll react to every message by <@${userId}> with ${emojiInput}.`));
  }

  // Try to map :name: to a guild emoji by name
  const maybeName = emojiInput.replace(/:/g, '');
  const guildEmoji = findGuildEmojiByName(message.guild, maybeName);
  if (guildEmoji) {
    emojiTrains.set(userId, guildEmoji.toString());
    return message.reply(catSay(`i'll react to every message by <@${userId}> with ${guildEmoji}.`));
  }

  // Otherwise expect a raw unicode emoji
  // simple sanity check: must contain at least one non-ascii char
  if (/[\u2190-\uFFFF]/.test(emojiInput)) {
    emojiTrains.set(userId, emojiInput);
    return message.reply(catSay(`i'll react to every message by <@${userId}> with ${emojiInput}.`));
  }

  return message.reply(catError("please provide a custom emoji mention like `<:cat:123>` **or** paste the actual emoji character (e.g., 😺)."));
}

async function handleUnemoji(message) {
  // Remove all trains in this guild by default, or just by author?
  // We'll support both: if they mention someone, clear that user; otherwise clear all.
  const args = parseArgs(message.content.slice(PREFIX.length).trim()).slice(1);
  if (args.length >= 1) {
    const userId = extractUserId(args[0]);
    if (!userId) return message.reply(catError("please mention a valid user to stop the emoji train."));
    const existed = emojiTrains.delete(userId);
    return message.reply(existed ? catSay(`stopped reacting to <@${userId}>.`) : catInfo(`there was no emoji train for <@${userId}>.`));
  } else {
    // nuke all trains
    emojiTrains.clear();
    return message.reply(catSay("stopped all emoji trains. 🛑"));
  }
}

async function handleHelp(message) {
  const lines = [
    catSay(`hi! i'm **YapYap** the cat bot. here are my toys:`),
    catInfo(`\`${PREFIX}help\` — show this menu`),
    catInfo(`\`${PREFIX}dm @user <message>\` — send a private whisper`),
    catInfo(`\`${PREFIX}emoji @user <emoji>\` — auto-react to their next messages (custom emoji mention like \`<:name:id>\` or paste a unicode emoji 😺)`),
    catInfo(`\`${PREFIX}unemoji [@user]\` — stop one train or all trains`),
    catInfo(`\`${PREFIX}snipe\` — show last 25 deleted messages in this channel`),
    catInfo(`say anything with the word \`jarvis\` — i'll ask Groq AI and reply`),
    catInfo(`\`${PREFIX}serverinfo\` — show server stats, oldest channel, earliest join, icons & banner`),
    catInfo(`\`${PREFIX}groupinfo\` — not available (Discord bots can't be in group DMs)`)
  ];
  return message.reply(lines.join('\n'));
}

async function handleServerInfo(message) {
  const guild = message.guild;
  if (!guild) return message.reply(catError("this command only works in servers."));

  await guild.fetch();
  await guild.members.fetch().catch(() => {});

  const oldestText = getOldestTextChannel(guild);
  const earliestMember = await getEarliestJoinedMember(guild);

  const embed = new EmbedBuilder()
    .setTitle(`😺 Server Info — ${guild.name}`)
    .setThumbnail(guild.iconURL({ size: 256 }))
    .setImage(guild.bannerURL({ size: 1024 }))
    .addFields(
      { name: "ID", value: `\`${guild.id}\``, inline: true },
      { name: "Owner", value: guild.ownerId ? `<@${guild.ownerId}>` : "Unknown", inline: true },
      { name: "Created", value: `<t:${Math.floor(guild.createdTimestamp/1000)}:F>`, inline: true },
      { name: "Members", value: `${guild.memberCount}`, inline: true },
      { name: "Channels", value: `${guild.channels.cache.size}`, inline: true },
      { name: "Roles", value: `${guild.roles.cache.size}`, inline: true },
      { name: "Boosts", value: `${guild.premiumSubscriptionCount ?? 0}`, inline: true },
      { name: "Locale", value: `${guild.preferredLocale}`, inline: true },
      { name: "Oldest Text Channel", value: oldestText ? `<#${oldestText.id}> (created <t:${Math.floor(oldestText.createdTimestamp/1000)}:R>)` : "None", inline: false },
      { name: "Earliest (non-bot) Join", value: earliestMember ? `<@${earliestMember.id}> (joined <t:${Math.floor((earliestMember.joinedTimestamp||0)/1000)}:R>)` : "Unknown", inline: false },
      { name: "Icon URL", value: guild.iconURL() || "None", inline: false },
      { name: "Banner URL", value: guild.bannerURL() || "None", inline: false }
    )
    .setColor(0xF39AC1);

  return message.reply({ content: catSay("here are your server whisker-stats!"), embeds: [embed] });
}

async function handleSnipe(message) {
  const channelId = message.channel.id;
  const deleted = deletedMessages.get(channelId) || [];
  
  if (deleted.length === 0) {
    return message.reply(catInfo("no deleted messages to snipe in this channel."));
  }

  const embed = new EmbedBuilder()
    .setTitle(`😺 Deleted Messages — ${message.channel.name || 'DM'}`)
    .setColor(0xFF6B6B)
    .setFooter({ text: `Showing ${deleted.length} deleted message${deleted.length === 1 ? '' : 's'}` });

  let description = '';
  for (let i = Math.max(0, deleted.length - 25); i < deleted.length; i++) {
    const msg = deleted[i];
    const timeSince = Math.floor((Date.now() - msg.deletedAt) / 1000);
    description += `**${msg.author}** (<t:${Math.floor(msg.deletedAt / 1000)}:R>)\n${msg.content.slice(0, 100)}${msg.content.length > 100 ? '...' : ''}\n\n`;
  }

  embed.setDescription(description.slice(0, 4096)); // Discord embed limit
  return message.reply({ content: catSay("here are the deleted messages i caught!"), embeds: [embed] });
}

// --- Message event ---
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  
  // Debug: Check if message is from our user
  if (message.author.id === client.user.id) {
    console.log(`🤖 Self-message detected: "${message.content}"`);
  }
  
  // Listen to commands from anyone (for testing with friends)
  // Uncomment the line below to restrict to only .windss
  // if (message.author.id !== '1128976793295142943') return;
  
  console.log(`💬 Message from ${message.author.username}: "${message.content}"`);

  // Emoji train reactor
  const trainEmoji = emojiTrains.get(message.author.id);
  if (trainEmoji) {
    try { await message.react(trainEmoji); } catch (e) {/* ignore */}
  }

  const content = message.content.trim();

  // Jarvis activation (case-insensitive) — ignore if it's a command
  if (!content.startsWith(PREFIX) && /jarvis/i.test(content)) {
    const thinking = await message.reply(catInfo("jarvis is sharpening his claws…"));
    const reply = await askJarvis(content);
    return thinking.edit(catSay(reply));
  }

  // Commands
  if (!content.startsWith(PREFIX)) return;
  
  console.log(`🔧 Processing command from ${message.author.username}: "${content}"`);
  const withoutPrefix = content.slice(PREFIX.length).trim();
  const [cmdName, ...rest] = parseArgs(withoutPrefix);
  const cmd = (cmdName || '').toLowerCase();
  console.log(`🎯 Command: "${cmd}" with args:`, rest);

  try {
    if (cmd === 'help') return handleHelp(message);
    if (cmd === 'dm') return handleDm(message, rest);
    if (cmd === 'emoji') return handleEmoji(message, rest);
    if (cmd === 'unemoji') return handleUnemoji(message);
    if (cmd === 'serverinfo') return handleServerInfo(message);
    if (cmd === 'snipe') return handleSnipe(message);
    if (cmd === 'groupinfo') {
      return message.reply(catError("discord bots can't join group DMs. this toy isn't available."));
    }

    // Unknown command
    return message.reply(catInfo(`i don't know that trick yet. try \`${PREFIX}help\`.`));
  } catch (err) {
    console.error(err);
    return message.reply(catError("something went wrong. toss me another yarn ball?"));
  }
});
// Track deleted messages
client.on('messageDelete', (message) => {
  if (message.author?.bot) return;
  
  const channelId = message.channel.id;
  if (!deletedMessages.has(channelId)) {
    deletedMessages.set(channelId, []);
  }
  
  const channelDeleted = deletedMessages.get(channelId);
  channelDeleted.push({
    content: message.content || '[Image/Embed/File]',
    author: message.author?.tag || 'Unknown User',
    deletedAt: Date.now(),
    messageId: message.id
  });
  
  // Keep only last 25 messages per channel
  if (channelDeleted.length > 25) {
    channelDeleted.shift();
  }
});

client.once('ready', (c) => {
  console.log(`✅ Logged in as ${c.user.tag}`);
  console.log(`🆔 User ID: ${c.user.id}`);
  console.log(`👤 Username: ${c.user.username}`);
  console.log(`🏷️ Display Name: ${c.user.displayName || 'N/A'}`);
});

client.login(process.env.DISCORD_TOKEN);