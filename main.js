// deno-lint-ignore-file
import { serve } from "https://deno.land/std@0.131.0/http/server.ts";
import {
  Bot,
  webhookCallback,
  Keyboard,
  InlineKeyboard,
  session,
} from "npm:grammy";
import handleBot from "./bot.js";

console.log(`Function "telegram-bot" up and running!`);

const token = Deno.env.get("cwMediaMindBot_TELEGRAM_BOT_TOKEN");

if (!token) {
  console.error("NO TOKEN FOUND!!!");
}

const bot = new Bot(token);

const handleUpdate = webhookCallback(bot, "std/http", {
  timeoutMilliseconds: 60000,
});

handleBot(bot);

serve(async (req) => {
  try {
    const url = new URL(req.url);
    const secret1 = url.searchParams.get("secret1");
    const secret2 = url.searchParams.get("secret2");
    const cwMediaMindBotSecretKey1 = Deno.env.get("cwMediaMindBotSecretKey1");
    const cwMediaMindBotSecretKey2 = Deno.env.get("cwMediaMindBotSecretKey2");

    if (!Boolean(secret1) || !Boolean(secret2)) {
      console.error("secret1 or secret2 was not found!!!");
      return new Response("Secret key wasn't found!!!", { status: 404 });
    }
    if (
      !Boolean(cwMediaMindBotSecretKey1) ||
      !Boolean(cwMediaMindBotSecretKey2)
    ) {
      console.error("Local key was not found!!!");
      return new Response("Local key wasn't found!!!", { status: 404 });
    }
    if (
      secret1 !== cwMediaMindBotSecretKey1 ||
      secret2 !== cwMediaMindBotSecretKey2
    ) {
      console.error("secret key wasn't matching !!!");
      return new Response("Secret key wasn't matching 🛑!!!", { status: 405 });
    }

    return await handleUpdate(req);
  } catch (error) {
    console.error("error:", error);
    return new Response("Internal Error", {
      status: 500,
    });
  }
});
