export const txt = {
  startCmd: `Hello! I am cwMediaMindBot. Try /help`,
  helpCmd: `/start - start the bot\n/abort - Abort the current process`,
};
// NOTE: custom details prompt
export const customDetailsPrompt = [
  {
    qn: `Choose details that you want:\n\nDo you want to include <b>Movie poster:</b>`,
    objKey: "imgUrl",
  },
  {
    qn: `<b>Genres:</b>`,
    objKey: "genres",
  },
  {
    qn: `<b>Cast:</b>`,
    objKey: "cast",
  },
  {
    qn: `<b>Directors/Creators:</b>`,
    objKey: "directors",
  },
  {
    qn: `<b>Overview:</b>`,
    objKey: "overview",
  },
  {
    qn: `<b>Show Type:</b>`,
    objKey: "showType",
  },
  {
    qn: `<b>Rating:</b>`,
    objKey: "rating",
  },
  {
    qn: `<b>Runtime:</b>`,
    objKey: "runtime",
  },
  {
    qn: `<b>View on (Extranal link):</b>`,
    objKey: "viewOn",
  },
  {
    qn: `Final question:\n\n<b>Stream option (OTT and TV channels):</b>`,
    objKey: "streamingOptions",
  },
];

export async function rapidApi(apiPath, queryObj) {
  const rapidApiKey = Deno.env.get("rapidApiKey_cwMediaMindBot");
  const rapidApiDomain = Deno.env.get("rapidApiDomain_cwMediaMindBot");

  // deno-lint-ignore no-extra-boolean-cast
  if (!Boolean(rapidApiKey) || !Boolean(rapidApiDomain)) {
    console.error("No rapid api key or domain found!!!");
    return;
  }

  const baseAndApiPath = `https://streaming-availability.p.rapidapi.com/shows${apiPath}?`;
  // NOTE:https://www.themoviedb.org/movie/24428 | https://www.imdb.com/title/tt0848228

  const url = new URL(baseAndApiPath);
  const params = new URLSearchParams(url.search);

  for (const key in queryObj) {
    params.set(key, queryObj[key]);
  }

  const options = {
    method: "GET",
    headers: {
      "x-rapidapi-key": rapidApiKey,
      "x-rapidapi-host": rapidApiDomain,
    },
  };
  try {
    const response = await fetch(url + params, options);
    const result = await response.json();
    return result;
  } catch (error) {
    console.error(error);
    throw new Error(`Failed to get: ${res.status}`);
  }
}

export function castProp(cast, fieldName, hashTag = false) {
  let c = "\n" + capitalize(fieldName) + ":\n----------\n";
  if (cast.length > 0) {
    if (cast.length === 1 && !hashTag) {
      c += `<a href='https://www.google.com/search?q=${cast[0]}'>${cast[0]}</a>\n\n`;
      return c;
    }
    cast.map((e, i) => {
      // https://www.google.com/search?q=avengers
      if (hashTag) {
        c += `#${e.name.replace(" ", "_")} `;
      } else {
        c += `${
          i + 1
        }. <a href='https://www.google.com/search?q=${e}'>${e}</a>\n`;
      }
    });
    c += "\n";
    return c;
  } else {
    console.warn("the array of length is 0");
    return "";
  }
}

export function captionFormat(movie) {
  let content = `🎬 Title: <b>${movie.title}</b>\n${
    movie?.releaseYear ? "🗓Year: <b>" + movie?.releaseYear + "</b>\n" : ""
  }🔊 Audio: <b>${movie.lang}</b>\n💿 Quality: <b>HQ HDRip</b>\n`;
  const skipProp = ["id", "imageSet", "imgUrl", "title", "lang", "releaseYear"];

  if (Object.keys(movie).length > 3) {
    content += "\n\n====================\n\n";
    for (const key in movie) {
      if (skipProp.includes(key) || !movie[key]) {
        continue;
      }
      if (movie[key] instanceof Array) {
        const needTag =
          key === "genres" || key === "streamingOptions" ? true : false;
        const a =
          key === "streamingOptions"
            ? avoidDuplication(movie[key])
            : movie[key];
        content += castProp(a, key, needTag);
      } else {
        if (key === "viewOn") {
          const s = movie[key].split("IMDB_AND_TMDB");
          content += `View on: <a href='https://www.imdb.com/title/${s[0]}'>IMDB</a> | <a href='https://www.themoviedb.org/${s[1]}'>TMDB</a>\n`;
        } else {
          content += `${capitalize(key)}: <b>${movie[key]}</b>\n`;
        }
      }
    }
  }

  return content;
}

export async function resetGlobalStateObj(g, c, deleteAllMsg = false) {
  // NOTE: ctx.update.callback_query is not always exist

  if (deleteAllMsg && g.msgToDelete.length > 0) {
    const chatId = c.update.callback_query
      ? c.update.callback_query.message.chat.id
      : c.chat.id; ////////////ALERT:make sure this c.chat.id is correct
    const s = g.msgToDeleteSpecific;
    if (s) {
      await c.api.deleteMessage(chatId, s);
    }
    await c.api.deleteMessages(chatId, g.msgToDelete);
  }
  return {
    msgToDelete: [],
    msgToDeleteSpecific: "",
    search: { country: "in" },
    isBasicPoster: true,
    selectedMovieId: "",
    result: [],
    mode: "",
    movieDetails: {},
    currentQn: 0,
  };
}

export async function editAndSend(ctx, msg, isMsgType = true) {
  if (!msg.id || !msg.chatId) {
    console.error("No message or chatId id found in edit and send");
  }
  try {
    if (isMsgType) {
      // Text msg
      return await ctx.api.editMessageText(
        msg.chatId,
        msg.id,
        msg.txt,
        msg?.paramObj
      );
    } else {
      // NOTE: photo caption
      return await ctx.api.editMessageCaption(
        msg.chatId,
        msg.id,
        msg?.paramObj
      );
    }
  } catch (error) {
    console.error("Error on edit and send:", error);
  }
}

function capitalize(str) {
  if (!str) return "";
  str = String(str).trim();
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function formatRuntime(mins) {
  const hours = Math.floor(mins / 60);
  const minutes = mins % 60;
  return `${hours}h ${minutes}m`;
}

function avoidDuplication(arr) {
  const unique = Array.from(
    new Map(arr.map((item) => [item.name, item])).values()
  );

  return unique;
}
