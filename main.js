// deno-lint-ignore-file
import { serve } from "https://deno.land/std@0.131.0/http/server.ts";
import {
  Bot,
  webhookCallback,
  Keyboard,
  InlineKeyboard,
  session,
} from "npm:grammy";
import { freeStorage } from "https://deno.land/x/grammy_storages@v2.5.1/free/src/mod.ts";
import handleBot from "./botDeployedVersion.js";

console.log(`Function "telegram-bot" up and running!`);

const token = Deno.env.get("cwMediaMindBot_TELEGRAM_BOT_TOKEN");

if (!token) {
  console.error("NO TOKEN FOUND!!!");
}

const bot = new Bot(token);

const handleUpdate = webhookCallback(bot, "std/http");

handleBot(bot);
/* 
completely user side for UI purpose
general text(searching) //avengers
-----------------------------------
1. Results for your search - 50 items found with inlineKeyboard and pagination
2. user picked 1 ,"confirm to create poster" and "Not this movie" and "abort" with inlineKeyboard //confirm=poster and overview
3. if he pressed confirm, "Default details" and "full details" and "custum details" and "aboart" with inline keyboard
4. if default? poster from tmdb and rest same
if full details? display all
if custom? ask each prompt with inline keyboard (if it year based prompt make him to enter as a text)

*/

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
      console.error("Local env var was not found!!!");
      return new Response("Local env var key wasn't found!!!", { status: 404 });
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
