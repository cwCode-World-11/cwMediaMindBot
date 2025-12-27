import { InlineKeyboard } from "npm:grammy";
import {
  txt,
  rapidApi,
  castProp,
  editAndSend,
  resetGlobalStateObj,
  captionFormat,
  formatRuntime,
  customDetailsPrompt,
  msgSticker,
  defaultObj,
} from "./utils.js";
import { getPersistentState, savePersistentState } from "./database.js";

const ITEMS_PER_PAGE = 5;
const stickerPackIdx = {
  ["1"]: 3,
  ["2"]: 4,
  ["3"]: 5,
  ["4"]: 6,
  ["5"]: 7,
  ["6"]: 8,
  ["7"]: 9,
  ["8"]: 10,
  ["9"]: 11,
  ["10"]: 12,
  ["11"]: 13,
  ["12"]: 14,
  ["13"]: 15,
  ["14"]: 16,
  ["15"]: 17,
  endLine: 19,
  endOfSeason: 33,
  end: 81,
};

function handleBot(bot) {
  bot.command("start", async (ctx) => {
    await ctx.reply(txt.startCmd, { parse_mode: "HTML" });
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(txt.helpCmd);
  });
  bot.command("episode_mode", async (ctx) => {
    await ctx.reply(
      "<b>Episode mode selected</b>\n\nSend a <b>series</b> name:",
      {
        parse_mode: "HTML",
      }
    );
    await savePersistentState(ctx.chat.id, {
      mode: "episodeMode",
      search: { country: "in", series_granularity: "episode" },
      msgToDelete: [],
      msgToDeleteSpecific: "",
      isBasicPoster: true,
      selectedMovieId: "",
      result: [],
      movieDetails: {},
      currentQn: 0,
    });
  });

  bot.command("abort", async (ctx) => {
    try {
      let globalStateObj = await getPersistentState(ctx.chat.id);

      globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
      await savePersistentState(ctx.chat.id, globalStateObj);
      await ctx.reply("Process aborted");
    } catch (error) {
      console.error("error:", error);
      await ctx.reply("Process fail to abort!!!");
    }
  });

  bot.on("message", async (ctx) => {
    const msg = ctx.message;
    const chatId = ctx.chat.id;
    const globalStateObj = (await getPersistentState(chatId)) || defaultObj;
    try {
      if (msg && msg.text) {
        const m = msg.text;
        if (m.startsWith("/")) {
          return await ctx.reply("There is no such command found");
        }
        globalStateObj.search.title = m;
        const result = await rapidApi("/search/title", globalStateObj.search);
        if (result.length > 0) {
          globalStateObj.page = 0;
          let r;
          if (globalStateObj.mode === "episodeMode") {
            // series only
            const series = result?.filter((e) => {
              if (e.showType === "series") return e;
            });
            r = series;
            globalStateObj.result = series;
          } else {
            // Movies + series + TV shows
            r = result;
            globalStateObj.result = result;
          }
          const replyMsg = await ctx.reply("Here is a searched result:", {
            reply_to_message_id: msg.message_id,
            reply_markup: pagination(0, r),
          });
          globalStateObj.msgToDelete.push(replyMsg.message_id); //NOTE: movie list msg
          await savePersistentState(chatId, globalStateObj);
          return;
        } else {
          return await ctx.reply("Sorry no search result found");
        }
      }
      // Fallback
      await ctx.reply(
        "I received something that I can't do anything yet — but I'm learning! ✨"
      );
    } catch (err) {
      console.error("handle error:", err);
      await ctx.reply("Oops — couldn't process that. 💔");
    }
  });

  // NOTE: handle callBackQueries (inline keyboard or button)
  // /page_2/
  bot.callbackQuery(/page_(\d+)/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    const page = parseInt(ctx.match[1]);
    const globalStateObj = await getPersistentState(
      ctx.update.callback_query.message.chat.id
    );
    globalStateObj.page = page;
    try {
      // const result = await rapidApi("/search/title", globalStateObj.search);

      await ctx.editMessageText("Here is a searched result:", {
        reply_markup: pagination(globalStateObj.page, globalStateObj.result),
      });
    } catch (error) {
      console.error("error:", error);
    }
    await savePersistentState(
      ctx.update.callback_query.message.chat.id,
      globalStateObj
    );
  });
  // /moviesOrShows_id/
  bot.callbackQuery(/^moviesOrShows_/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    const id = await ctx.callbackQuery.data.split("_")[1];
    const globalStateObj = await getPersistentState(
      ctx.update.callback_query.message.chat.id
    );

    const movie = globalStateObj?.result?.find((e) => {
      if (id === e.id) {
        return e;
      }
    });

    if (movie) {
      if (
        globalStateObj.msgToDelete.length > 0 &&
        !globalStateObj.msgToDelete[0] //NOTE:movie list msg
      ) {
        console.error(
          "can't find you sent message id for replying to your message"
        );
      } else {
        const inlineKeyboard = new InlineKeyboard();

        globalStateObj.selectedMovieId = id;
        const imgUrl = movie.imageSet.verticalPoster.w240;
        const caption = `<b>Confirmation:\n------------------</b>\n\nTitle: <b>${
          movie.title
        } ${
          movie?.releaseYear ? "(" + movie?.releaseYear + ")" : ""
        }</b>\nOverview: <b>${movie.overview}</b>\n\n${castProp(
          movie.cast,
          "Cast"
        )}`;

        if (globalStateObj.mode === "episodeMode") {
          inlineKeyboard.text("Confirm", "episodeMode_confirm");
        } else {
          inlineKeyboard.text("Basic details", "selectLang_basic");
          inlineKeyboard.text("Extra details", "selectLang_extra"); //Confirm,back,abort
          inlineKeyboard.row();
          inlineKeyboard.text("Full details", "selectLang_full"); //Confirm,back,abort
          inlineKeyboard.text("Custom details", "selectLang_custom"); //NOTE: yes,no,that's enough,abort
        }
        inlineKeyboard.row();
        inlineKeyboard.text("Not this one", "back_to_list");
        inlineKeyboard.text("Abort", "cancelProcess");
        await ctx.replyWithPhoto(imgUrl, {
          reply_to_message_id: globalStateObj.msgToDelete[0],
          reply_markup: inlineKeyboard,
          parse_mode: "HTML",
          caption,
        });
      }
      await savePersistentState(
        ctx.update.callback_query.message.chat.id,
        globalStateObj
      );
    } else {
      console.error("can't find movie/show in existed data");
    }
    // await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^selectLang/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    const mode = ctx.callbackQuery.data.split("_")[1];
    const globalStateObj = await getPersistentState(
      ctx.update.callback_query.message.chat.id
    );
    globalStateObj.mode = mode;

    const inlineKeyboard = new InlineKeyboard();

    inlineKeyboard.text("Tamil Only", `audio_Tamil`);
    inlineKeyboard.text("English Only", "audio_English");
    inlineKeyboard.row();
    inlineKeyboard.text("Tamil, Mul", "audio_Tamil, Mul");
    inlineKeyboard.text("English, Mul", "audio_English, Mul");
    inlineKeyboard.row();
    inlineKeyboard.text("Other", "audio_Other");

    const aaa = await editAndSend(
      ctx,
      {
        chatId: ctx.update.callback_query.message.chat.id,
        id: ctx.update.callback_query.message.message_id,
        paramObj: {
          reply_markup: inlineKeyboard,
          caption: "Select available language:",
        },
      },
      false
    );
    globalStateObj.msgToDelete.push(aaa.message_id);

    await savePersistentState(
      ctx.update.callback_query.message.chat.id,
      globalStateObj
    );
  });

  bot.callbackQuery(/^audio_/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    const lang = ctx.callbackQuery.data.split("_")[1];
    let globalStateObj = await getPersistentState(
      ctx.update.callback_query.message.chat.id
    );
    const movie = globalStateObj?.result?.find((e) => {
      if (e.id === globalStateObj.selectedMovieId) {
        return e;
      }
    });
    if (!movie) {
      console.error("No movie found on audio process");
      return;
    }
    if (globalStateObj.mode === "basic") {
      // NOTE: sent final poster
      const imgUrl = movie?.imageSet?.verticalPoster?.w720;
      const m = { title: movie.title, lang, releaseYear: movie.releaseYear };
      const caption = captionFormat(m);
      await ctx.replyWithPhoto(imgUrl, { parse_mode: "HTML", caption });
      globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
      await savePersistentState(
        ctx.update.callback_query.message.chat.id,
        globalStateObj
      );
    } else {
      // advanced
      if (globalStateObj.mode === "extra") {
        const m = {
          lang,
          title: movie.title,
          releaseYear: movie?.releaseYear,
          genres: movie?.genres,
          cast: movie?.cast,
          directors: movie?.directors,
          overview: movie?.overview,
        };
        globalStateObj.movieDetails = m;
        globalStateObj.movieDetails.imgUrl =
          movie?.imageSet?.verticalPoster?.w720;
        const inlineKeyboard = new InlineKeyboard();

        inlineKeyboard.text("Confirm", `confirm_extraDetails`);
        inlineKeyboard.text(
          "Back",
          "moviesOrShows_" + globalStateObj.selectedMovieId
        );
        inlineKeyboard.row();
        inlineKeyboard.text("Abort", "cancelProcess");

        const caption = captionFormat(m);
        await editAndSend(
          ctx,
          {
            chatId: ctx.update.callback_query.message.chat.id,
            id: ctx.update.callback_query.message.message_id,
            paramObj: {
              caption,
              parse_mode: "HTML",
              reply_markup: inlineKeyboard,
            },
          },
          false
        );
        await savePersistentState(
          ctx.update.callback_query.message.chat.id,
          globalStateObj
        );
        // await ctx.replyWithPhoto(imgUrl, { parse_mode: "HTML", caption, });
      } else if (globalStateObj.mode === "full") {
        const streamingOptions = movie?.streamingOptions?.in?.map((e) => {
          return { name: e?.service?.name };
        });
        const m = {
          lang,
          title: movie.title,
          releaseYear: movie?.releaseYear,
          genres: movie?.genres,
          cast: movie?.cast,
          directors: movie?.directors,
          Creators: movie["creators"],
          seasons: movie["seasonCount"],
          episodes: movie["episodeCount"],
          overview: movie?.overview,
          showType: movie?.showType,
          rating: movie.rating
            ? (parseInt(movie.rating) / 10).toFixed(1) + " / 10"
            : null,
          runtime: movie.runtime
            ? formatRuntime(parseInt(movie.runtime))
            : null,
          viewOn: movie?.imdbId + "IMDB_AND_TMDB" + movie?.tmdbId,
          streamingOptions,
        };
        globalStateObj.movieDetails = m;
        globalStateObj.movieDetails.imgUrl =
          movie?.imageSet?.verticalPoster?.w720;
        const inlineKeyboard = new InlineKeyboard();

        inlineKeyboard.text("Confirm", `confirm_fullDetails`);
        inlineKeyboard.text(
          "Back",
          "moviesOrShows_" + globalStateObj.selectedMovieId
        );
        inlineKeyboard.row();
        inlineKeyboard.text("Abort", "cancelProcess");

        const caption = captionFormat(m);
        await editAndSend(
          ctx,
          {
            chatId: ctx.update.callback_query.message.chat.id,
            id: ctx.update.callback_query.message.message_id,
            paramObj: {
              caption,
              parse_mode: "HTML",
              reply_markup: inlineKeyboard,
            },
          },
          false
        );
        await savePersistentState(
          ctx.update.callback_query.message.chat.id,
          globalStateObj
        );
      } else {
        // Custom
        globalStateObj.movieDetails = {
          title: movie.title,
          lang,
          releaseYear: movie.releaseYear,
        };

        const inlineKeyboard = new InlineKeyboard();

        inlineKeyboard.text("Yes", `customDetailsPrompt_yes`);
        inlineKeyboard.text("No", "customDetailsPrompt_no");
        inlineKeyboard.row();
        inlineKeyboard.text(
          "That's enough, Get poster",
          "customDetailsPrompt_displayPoster"
        );
        const msgId = await ctx.replyWithPhoto(
          movie?.imageSet?.verticalPoster?.w720,
          {
            parse_mode: "HTML",
            reply_markup: inlineKeyboard,
            caption: customDetailsPrompt[0].qn,
          }
        );
        globalStateObj.msgToDeleteSpecific = msgId.message_id;
        await savePersistentState(
          ctx.update.callback_query.message.chat.id,
          globalStateObj
        );
      }
    }
  });

  bot.callbackQuery(/^customDetailsPrompt_/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    const cId = ctx.update.callback_query.message.chat.id;
    let globalStateObj = await getPersistentState(cId);
    // NOTE:currentQn=index of array
    const ans = ctx.callbackQuery.data.split("_")[1];
    const movie = globalStateObj?.result?.find(
      (e) => e.id === globalStateObj.selectedMovieId
    );

    if (!movie) {
      globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
      await savePersistentState(cId, globalStateObj);
      return await ctx.reply("Can't find the movie in my list");
    }

    const inlineKeyboard = new InlineKeyboard();

    inlineKeyboard.text("Yes", `customDetailsPrompt_yes`);
    inlineKeyboard.text("No", "customDetailsPrompt_no");
    inlineKeyboard.row();
    inlineKeyboard.text(
      "That's enough, Get poster",
      "customDetailsPrompt_displayPoster"
    );

    const key = customDetailsPrompt[globalStateObj?.currentQn]?.objKey;

    if (
      globalStateObj.currentQn >= customDetailsPrompt.length - 1 ||
      ans === "displayPoster"
    ) {
      // GET POSTER
      if (key === "streamingOptions" && ans == "yes") {
        const streamingOptions = movie?.streamingOptions?.in?.map((e) => {
          return { name: e?.service?.name };
        });
        globalStateObj.movieDetails[key] = streamingOptions;
      }
      await savePersistentState(
        ctx.update.callback_query.message.chat.id,
        globalStateObj
      );
      await getPoster(ctx); //NOTE: deleteAll and send msg and save on db
      return;
    }

    if (key === "imgUrl") {
      // NOTE: delete photo and send message as text, no matter what(yes or no)
      if (ans === "yes") {
        globalStateObj.movieDetails[key] =
          movie?.imageSet?.verticalPoster?.w720;
      }

      await ctx.api.deleteMessage(
        ctx.update.callback_query.message.chat.id,
        globalStateObj.msgToDeleteSpecific
      );
      globalStateObj = removeId(
        globalStateObj,
        ctx.callbackQuery.message.message_id
      );
      const msgId = await ctx.reply(
        customDetailsPrompt[globalStateObj.currentQn + 1].qn,
        {
          parse_mode: "HTML",
          reply_markup: inlineKeyboard,
        }
      );
      globalStateObj.currentQn += 1;
      globalStateObj.msgToDeleteSpecific = msgId.message_id;
      await savePersistentState(
        ctx.update.callback_query.message.chat.id,
        globalStateObj
      );
      return;
    }
    if (ans === "yes") {
      if (key === "viewOn") {
        globalStateObj.movieDetails[key] =
          movie?.imdbId + "IMDB_AND_TMDB" + movie?.tmdbId;
      } else if (key === "streamingOptions") {
        const streamingOptions = movie?.streamingOptions?.in?.map((e) => {
          return { name: e?.service?.name };
        });
        globalStateObj.movieDetails[key] = streamingOptions;
      } else if (key === "runtime") {
        globalStateObj.movieDetails[key] = movie.runtime
          ? formatRuntime(parseInt(movie.runtime))
          : null;
      } else if (key === "rating") {
        globalStateObj.movieDetails[key] = movie.rating
          ? (parseInt(movie.rating) / 10).toFixed(1) + " / 10"
          : null;
      } else {
        globalStateObj.movieDetails["Creators"] = movie["creators"];
        globalStateObj.movieDetails["seasons"] = movie["seasonCount"];
        globalStateObj.movieDetails["episodes"] = movie["episodeCount"];
        globalStateObj.movieDetails[key] = movie[key];
        await savePersistentState(
          ctx.update.callback_query.message.chat.id,
          globalStateObj
        );
      }
    }

    const msg = {
      chatId: ctx.update.callback_query.message.chat.id,
      id: globalStateObj.msgToDeleteSpecific,
      txt: customDetailsPrompt[globalStateObj.currentQn + 1].qn,
      paramObj: {
        parse_mode: "HTML",
        reply_markup: inlineKeyboard,
      },
    };
    await editAndSend(ctx, msg);
    globalStateObj.currentQn += 1;
    await savePersistentState(
      ctx.update.callback_query.message.chat.id,
      globalStateObj
    );
  });
  // Not this one
  bot.callbackQuery(/back_to_list/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    const c = ctx.update.callback_query;
    let globalStateObj = await getPersistentState(
      ctx.update.callback_query.message.chat.id
    );
    globalStateObj = removeId(globalStateObj, c.message.message_id);
    await ctx.api.deleteMessage(c.message.chat.id, c.message.message_id);
    globalStateObj.selectedMovieId = "";

    await savePersistentState(
      ctx.update.callback_query.message.chat.id,
      globalStateObj
    );
  });

  bot.callbackQuery(/cancelProcess/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    // NOTE: ctx.update.callback_query is not always exist
    const msgObj = ctx.update.callback_query.message;
    let globalStateObj = await getPersistentState(msgObj.chat.id);

    globalStateObj = removeId(globalStateObj, msgObj.message_id);
    await ctx.api.deleteMessage(msgObj.chat.id, msgObj.message_id);
    await ctx.reply("Process aborted");
    globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
    // await ctx.answerCallbackQuery();
    await savePersistentState(msgObj.chat.id, globalStateObj);
  });

  bot.callbackQuery(/episodeMode_confirm/, (ctx) => {
    // 1. ACKNOWLEDGE IMMEDIATELY (No await on database yet)
    // This stops the loading spinner and tells Telegram "I got it."
    ctx.answerCallbackQuery().catch(() => {});

    // 2. RUN EVERYTHING ELSE IN THE BACKGROUND
    // We do not 'await' this. This lets the main function return 200 OK to Telegram
    // in milliseconds, killing the retry loop.
    handleEpisodeLogic(ctx).catch((err) =>
      console.error("Process Error:", err)
    );
  });

  // Move ALL logic here
  async function handleEpisodeLogic(ctx) {
    const msgObj = ctx.update.callback_query.message;
    const cId = msgObj.chat.id;

    // Now we do the heavy awaits
    let globalStateObj = await getPersistentState(cId);

    // Deletion Logic
    if (globalStateObj.isBasicPoster) {
      try {
        await ctx.api.deleteMessage(cId, msgObj.message_id);
        globalStateObj = removeId(globalStateObj, msgObj.message_id);
        globalStateObj.isBasicPoster = false;
        await savePersistentState(cId, globalStateObj);
      } catch (e) {
        console.error("Cleanup failed, moving on...", e);
      }
    }

    const movie = globalStateObj?.result?.find(
      (e) => e.id === globalStateObj?.selectedMovieId
    );
    if (!movie) return;

    // Send Poster
    const imgUrl = movie.imageSet.verticalPoster.w720;
    if (imgUrl) {
      await ctx.replyWithPhoto(imgUrl, {
        parse_mode: "HTML",
        caption: `Title: <b>${movie.title}</b>`,
      });
    } else {
      await ctx.reply(movie.title);
    }

    // Seasons Loop
    for (const [idx, s] of (movie.seasons || []).entries()) {
      await sleep(500);
      await msgSticker(ctx, stickerPackIdx[idx + 1]);

      if (s.firstAirYear) {
        await ctx.reply(s.firstAirYear.toString());
      }

      let msg = "";
      for (const [idxOfE, e] of (s.episodes || []).entries()) {
        msg += `${idxOfE + 1}. <b>${e.title}</b>\n\n${e.overview || ""}\n\n\n`;
      }

      // Send Episodes
      if (msg.length <= 4000) {
        await ctx.reply(msg, { parse_mode: "HTML" });
      } else {
        for (const [idxOfE, e] of (s.episodes || []).entries()) {
          await ctx.reply(
            `${idxOfE + 1}. <b>${e.title}</b>\n\n${e.overview || ""}`,
            { parse_mode: "HTML" }
          );
          await sleep(300);
        }
      }

      await msgSticker(ctx, stickerPackIdx.endOfSeason);
      await msgSticker(ctx, stickerPackIdx.endLine);
    }

    await msgSticker(ctx, stickerPackIdx.end);

    // Final State Save
    globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
    await savePersistentState(cId, globalStateObj);
  }

  // Handle the dummy buttons (Counter or blank spaces)
  bot.callbackQuery("noop", async (ctx) => {
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/confirm_extraDetails/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    // await ctx.answerCallbackQuery();
    let globalStateObj = await getPersistentState(
      ctx.update.callback_query.message.chat.id
    );
    await ctx.replyWithPhoto(globalStateObj?.movieDetails?.imgUrl, {
      caption: captionFormat(globalStateObj.movieDetails),
      parse_mode: "HTML",
    });

    globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
    await savePersistentState(
      ctx.update.callback_query.message.chat.id,
      globalStateObj
    );
  });
  bot.callbackQuery(/confirm_fullDetails/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    let globalStateObj = await getPersistentState(
      ctx.update.callback_query.message.chat.id
    );
    await ctx.replyWithPhoto(globalStateObj?.movieDetails?.imgUrl, {
      caption: captionFormat(globalStateObj.movieDetails),
      parse_mode: "HTML",
    });

    globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
    await savePersistentState(
      ctx.update.callback_query.message.chat.id,
      globalStateObj
    );
  });
  bot.callbackQuery(/customDetails/, async (ctx) => {
    ctx.answerCallbackQuery().catch(() => {});
    const globalStateObj = await getPersistentState(
      ctx.update.callback_query.message.chat.id
    );
    const inlineKeyboard = new InlineKeyboard();

    inlineKeyboard.text("Tamil Only", `audio_Tamil`);
    inlineKeyboard.text("English Only", "audio_English");
    inlineKeyboard.row();
    inlineKeyboard.text("Tamil, Mul", "audio_Tamil, Mul");
    inlineKeyboard.text("English, Mul", "audio_English, Mul");
    inlineKeyboard.text("Other", "audio_Other");

    const aaa = await editAndSend(
      ctx,
      {
        chatId: ctx.update.callback_query.message.chat.id,
        id: ctx.update.callback_query.message.message_id,
        paramObj: {
          reply_markup: inlineKeyboard,
          caption: "Select available language:",
        },
      },
      false
    );
    globalStateObj.msgToDelete.push(aaa.message_id);
    // await ctx.answerCallbackQuery();
    await savePersistentState(
      ctx.update.callback_query.message.chat.id,
      globalStateObj
    );
  });
}

function pagination(page, items) {
  const start = page * ITEMS_PER_PAGE;
  const end = start + ITEMS_PER_PAGE;
  const currentItems = items.slice(start, end);
  const totalPages = Math.ceil(items.length / ITEMS_PER_PAGE);

  const inlineKeyboard = new InlineKeyboard();

  currentItems.forEach((moviesOrShows) => {
    inlineKeyboard.text(
      `${moviesOrShows?.title} ${
        moviesOrShows?.releaseYear ? "(" + moviesOrShows?.releaseYear + ")" : ""
      }`,
      `moviesOrShows_${moviesOrShows.id}`
    );
    inlineKeyboard.row();
  });

  if (page > 0) {
    inlineKeyboard.text(`Prev`, `page_${page - 1}`);
  }
  inlineKeyboard.text(`${page + 1} / ${totalPages}`, "noop");
  if (page < totalPages - 1) {
    inlineKeyboard.text(`Next`, `page_${page + 1}`);
  }

  return inlineKeyboard;
}

async function getPoster(ctx) {
  const chatId = ctx.update.callback_query.message.chat.id || ctx.chat.id;
  let globalStateObj = await getPersistentState(chatId);
  try {
    if (!globalStateObj.movieDetails.title) {
      globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
      await savePersistentState(chatId, globalStateObj);

      return;
    }
    const caption = captionFormat(globalStateObj.movieDetails);
    if (globalStateObj.movieDetails.imgUrl) {
      await ctx.replyWithPhoto(globalStateObj.movieDetails.imgUrl, {
        parse_mode: "HTML",
        caption,
      });
    } else {
      await ctx.reply(caption, { parse_mode: "HTML" });
    }
  } catch (error) {
    console.error("Error on getting/displaying poster:", error);
  }
  globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
  await savePersistentState(chatId, globalStateObj);
}

function removeId(g, id) {
  const msgIdArr = g.msgToDelete.filter((e) => {
    if (id !== e) {
      return e;
    }
  });
  const msgIdSpecific =
    g.msgToDeleteSpecific === id ? "" : g.msgToDeleteSpecific;
  return {
    ...g,
    msgToDelete: msgIdArr,
    msgToDeleteSpecific: msgIdSpecific,
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default handleBot;
