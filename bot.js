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
} from "./utils.js";

let globalStateObj = {
  msgToDelete: [],
  msgToDeleteSpecific: "",
  search: { country: "in" },
  mode: "", //basic,extra,full,custom
  selectedMovieId: "",
  result: [],
  movieDetails: {},
  currentQn: 0,
};
const ITEMS_PER_PAGE = 5;

// ALERT: don't forget to chage tmdb poster, remove all logs

function handleBot(bot) {
  bot.command("start", async (ctx) => {
    await ctx.reply(txt.startCmd);
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(txt.helpCmd);
  });

  bot.command("precised", async (ctx) => {
    await ctx.reply(txt.helpCmd);
  });
  bot.command("abort", async (ctx) => {
    globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
    await ctx.reply("Process aborted");
  });

  bot.on("message", async (ctx) => {
    const msg = ctx.message;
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
          globalStateObj.result = result;
          const replyMsg = await ctx.reply("Here is a searched result:", {
            reply_to_message_id: msg.message_id,
            reply_markup: pagination(0, result),
          });
          globalStateObj.msgToDelete.push(replyMsg.message_id); //NOTE: movie list msg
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
    const page = parseInt(ctx.match[1]);
    globalStateObj.page = page;
    try {
      // const result = await rapidApi("/search/title", globalStateObj.search);

      await ctx.editMessageText("Here is a searched result:", {
        reply_markup: pagination(globalStateObj.page, globalStateObj.result),
      });
    } catch (error) {
      console.error("error:", error);
    }
    // await ctx.answerCallbackQuery();
  });
  // /moviesOrShows_id/
  bot.callbackQuery(/^moviesOrShows_/, async (ctx) => {
    const id = await ctx.callbackQuery.data.split("_")[1];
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

        const inlineKeyboard = new InlineKeyboard();

        inlineKeyboard.text("Basic details", "selectLang_basic");
        inlineKeyboard.text("Extra details", "selectLang_extra"); //Confirm,back,abort
        inlineKeyboard.row();
        inlineKeyboard.text("Full details", "selectLang_full"); //Confirm,back,abort
        inlineKeyboard.text("Custom details", "selectLang_custom"); //NOTE: yes,no,that's enough,abort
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
    } else {
      console.error("can't find movie/show in existed data");
    }
    // await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/^selectLang/, async (ctx) => {
    const mode = ctx.callbackQuery.data.split("_")[1];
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
  });

  bot.callbackQuery(/^audio_/, async (ctx) => {
    const lang = ctx.callbackQuery.data.split("_")[1];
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
          "that's enough, Get poster",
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
      }
    }
  });

  bot.callbackQuery(/^customDetailsPrompt_/, async (ctx) => {
    // NOTE:currentQn=index of array
    const ans = ctx.callbackQuery.data.split("_")[1];
    const movie = globalStateObj?.result?.find(
      (e) => e.id === globalStateObj.selectedMovieId
    );

    const inlineKeyboard = new InlineKeyboard();

    inlineKeyboard.text("Yes", `customDetailsPrompt_yes`);
    inlineKeyboard.text("No", "customDetailsPrompt_no");
    inlineKeyboard.row();
    inlineKeyboard.text(
      "that's enough, Get poster",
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
      await getPoster(ctx); //deleteAll and send msg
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
      const msgId = await ctx.reply(
        customDetailsPrompt[globalStateObj.currentQn + 1].qn,
        {
          parse_mode: "HTML",
          reply_markup: inlineKeyboard,
        }
      );
      globalStateObj.currentQn += 1;
      globalStateObj.msgToDeleteSpecific = msgId.message_id;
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
  });

  bot.callbackQuery(/back_to_list/, async (ctx) => {
    const c = ctx.update.callback_query;
    await ctx.api.deleteMessage(c.message.chat.id, c.message.message_id);
    globalStateObj.selectedMovieId = "";
  });

  bot.callbackQuery(/cancelProcess/, async (ctx) => {
    // NOTE: ctx.update.callback_query is not always exist
    await ctx.api.deleteMessage(
      ctx.update.callback_query.message.chat.id,
      ctx.update.callback_query.message.message_id
    );
    await ctx.reply("Process aborted");
    globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
    // await ctx.answerCallbackQuery();
  });

  // Handle the dummy buttons (Counter or blank spaces)
  bot.callbackQuery("noop", async (ctx) => {
    await ctx.answerCallbackQuery();
  });

  bot.callbackQuery(/confirm_extraDetails/, async (ctx) => {
    // await ctx.answerCallbackQuery();

    await ctx.replyWithPhoto(globalStateObj?.movieDetails?.imgUrl, {
      caption: captionFormat(globalStateObj.movieDetails),
      parse_mode: "HTML",
    });

    globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
  });
  bot.callbackQuery(/confirm_fullDetails/, async (ctx) => {
    await ctx.replyWithPhoto(globalStateObj?.movieDetails?.imgUrl, {
      caption: captionFormat(globalStateObj.movieDetails),
      parse_mode: "HTML",
    });

    globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);
  });
  bot.callbackQuery(/customDetails/, async (ctx) => {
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
  try {
    if (!globalStateObj.movieDetails.title) {
      globalStateObj = await resetGlobalStateObj(globalStateObj, ctx, true);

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
}

export default handleBot;
