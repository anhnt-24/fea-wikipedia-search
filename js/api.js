"use strict";

/**
 * Error type for every failure the API layer can produce, so the UI can react
 * to the *kind* of problem instead of matching on message strings.
 *
 * kind: "network" | "rate-limit" | "http" | "parse" | "api" | "not-found"
 */
class WikipediaApiError extends Error {
  constructor(message, { kind = "unknown", status = null } = {}) {
    super(message);
    this.name = "WikipediaApiError";
    this.kind = kind;
    this.status = status;
  }
}

/**
 * All Wikipedia API access lives here. This layer knows nothing about the DOM:
 * it takes plain arguments and returns plain data, which keeps it testable and
 * lets the UI layer stay free of fetch logic.
 */
class WikipediaAPI {
  static BASE_URL = "https://en.wikipedia.org/w/api.php";

  /** Builds a fully-encoded API URL from a params object. */
  buildUrl(params) {
    const url = new URL(WikipediaAPI.BASE_URL);
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.set(key, String(value));
    });
    return url.toString();
  }

  /**
   * Single choke point for every request: performs the fetch and turns any
   * failure (offline, rate limit, bad status, bad JSON, API-level error) into a
   * WikipediaApiError. AbortErrors are re-thrown untouched so callers can tell
   * "cancelled" apart from "failed".
   */
  async request(params, { signal } = {}) {
    let response;

    try {
      response = await fetch(this.buildUrl(params), { signal });
    } catch (error) {
      if (error.name === "AbortError") throw error;
      throw new WikipediaApiError(
        "Could not reach Wikipedia. Check your internet connection and try again.",
        { kind: "network" }
      );
    }

    if (response.status === 429) {
      throw new WikipediaApiError(
        "Too many requests to Wikipedia. Please wait a moment and try again.",
        { kind: "rate-limit", status: 429 }
      );
    }

    if (!response.ok) {
      throw new WikipediaApiError(
        `Wikipedia responded with an error (${response.status}). Please try again.`,
        { kind: "http", status: response.status }
      );
    }

    let data;
    try {
      data = await response.json();
    } catch (error) {
      // Aborting mid-body rejects json() too — that is a cancellation, not a
      // malformed response, so it must not surface as an error to the user.
      if (error.name === "AbortError") throw error;
      throw new WikipediaApiError("Received an unreadable response from Wikipedia.", {
        kind: "parse",
      });
    }

    // The API answers with HTTP 200 even for its own errors.
    if (data.error) {
      throw new WikipediaApiError(data.error.info || "Wikipedia rejected the request.", {
        kind: "api",
      });
    }

    return data;
  }

  /** Maps a raw API page object onto the shape the UI consumes. */
  static toArticle(page) {
    return {
      pageid: page.pageid,
      title: page.title,
      extract: page.extract || "",
      thumbnail: page.thumbnail ? page.thumbnail.source : null,
      url: page.fullurl || null,
    };
  }

  /**
   * Searches articles, returning plain-text intro extracts and thumbnails.
   * @returns {Promise<Array>} results in Wikipedia's own relevance order
   */
  async search(query, { limit = 20, signal } = {}) {
    const data = await this.request(
      {
        action: "query",
        generator: "search",
        gsrsearch: query,
        gsrlimit: limit,
        prop: "pageimages|extracts",
        exintro: 1,
        explaintext: 1,
        exlimit: "max",
        pithumbsize: 400,
        format: "json",
        origin: "*",
      },
      { signal }
    );

    const pages = data.query && data.query.pages;
    if (!pages) return []; // no matches: the API omits `pages` entirely

    // `pages` is keyed by page id, so it arrives unordered. `index` carries the
    // search ranking — sorting by it preserves relevance order.
    return Object.values(pages)
      .sort((a, b) => a.index - b.index)
      .map((page) => WikipediaAPI.toArticle(page));
  }

  /** Fetches one full article (HTML extract, image, canonical url). */
  async getArticle(title, { signal } = {}) {
    const data = await this.request(
      {
        action: "query",
        titles: title,
        prop: "extracts|pageimages|info",
        pithumbsize: 400,
        inprop: "url",
        redirects: 1,
        format: "json",
        origin: "*",
      },
      { signal }
    );

    const pages = data.query && data.query.pages;
    const page = pages ? Object.values(pages)[0] : null;

    // A missing page still comes back as a page object, flagged with `missing`.
    if (!page || page.missing !== undefined) {
      throw new WikipediaApiError(`The article “${title}” could not be found.`, {
        kind: "not-found",
      });
    }

    return WikipediaAPI.toArticle(page);
  }
}
