import express from "express";
import { Bot, session, InlineKeyboard } from "grammy";
import { storage } from "./storage";
import OpenAI from "openai";

// ---------------------
// ENV VARIABLES
// ---------------------
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN!;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY!;
const OWNER_ID = process.env.OWNER_ID || "8468885661";

// ---------------------
// OpenAI Setup
// ---------------------
const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

// Example function to generate text using OpenAI
async function generateText(prompt: string) {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7
    });
    return response.choices[0].message?.content || "No response";
  } catch (err) {
    console.error("OpenAI Error:", err);
    return "Error generating text";
  }
}

// ---------------------
// Express server (for Render 24/7)
// ---------------------
const app = express();
const PORT = process.env.PORT || 10000;

app.get("/", (req, res) => res.send("🤖 Bot is alive!"));

app.listen(PORT, () => console.log(Server running on port ${PORT}));

// ---------------------
// Telegram Bot Setup
// ---------------------
interface SessionData {
  step: 'idle' | 'awaiting_proof' | 'confirming_category' | 'admin_edit_setting';
  selectedPlanId?: number;
  selectedCategoryId?: number;
  editKey?: string;
  chatCount: number;
}

export const bot = new Bot<any>(BOT_TOKEN, { client: { timeout: 30000 } });
bot.use(session({ initial: (): SessionData => ({ step: 'idle', chatCount: 0 }) }));

// ---------------------
// User storage setup
// ---------------------
bot.use(async (ctx, next) => {
  if (ctx.from) {
    const tid = ctx.from.id.toString();
    storage.getUserByTelegramId(tid).then(user => {
      if (!user) {
        storage.createUser({
          telegramId: tid,
          username: ctx.from?.username || null,
          firstName: ctx.from!.first_name,
          lastName: ctx.from!.last_name || null,
          isAdmin: tid === OWNER_ID,
          isOwner: tid === OWNER_ID
        }).catch(console.error);
      }
    });
  }
  await next();
});

const isAdmin = async (ctx: any) => {
  const u = await storage.getUserByTelegramId(ctx.from?.id.toString() || "");
  return u?.isAdmin || u?.isOwner;
};

// ---------------------
// Commands
// ---------------------
bot.command("start", async (ctx) => {
  const welcome = await storage.getSetting("welcome_message");
  const cats = await storage.getCategories();
  const kb = new InlineKeyboard();
  cats.forEach(c => kb.text(c.name, cat_click:${c.id}).row());
  if (await isAdmin(ctx)) kb.text("🛠 Admin Panel", "admin_main").row();
  await ctx.reply(welcome?.value || "Welcome!", { reply_markup: kb, protect_content: true });
});

bot.command("askai", async (ctx) => {
  const prompt = ctx.message.text.replace("/askai", "").trim();
  if (!prompt) return ctx.reply("Send a question after /askai");
  const answer = await generateText(prompt);
  await ctx.reply(answer);
});

// ---------------------
// Start bot
// ---------------------
bot.start({ drop_pending_updates: true });
console.log("🤖 Bot is running 24x7 on Render with OpenAI!");