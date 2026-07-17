"use strict";

const MIN_QUERY_LENGTH = 3;
const SUGGESTION_DEBOUNCE_MS = 500;
const SUGGESTION_LIMIT = 3;
const SEARCH_LIMIT = 20;

/** Delays `fn` until `wait`ms have passed without another call. */
function debounce(fn, wait) {
  let timer = null;
  return function debounced(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

/**
 * Wires the API and UI layers together and owns the application state.
 */
class App {
  constructor(api, ui) {
    this.api = api;
    this.ui = ui;

    // Keeping the last search here is what lets "Back to results" restore the
    // previous view without re-fetching anything.
    this.state = { query: "", results: [], scrollY: 0, hasResults: false };

    // One controller per concern so a slow suggestion can never cancel a search.
    this.suggestController = null;
    this.searchController = null;
    this.articleController = null;

    this.requestSuggestions = debounce(
      (query) => this.loadSuggestions(query),
      SUGGESTION_DEBOUNCE_MS
    );
  }

  init() {
    this.ui.form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.runSearch(this.ui.query);
    });

    this.ui.input.addEventListener("input", () => this.onInput());

    // Suggestions
    this.ui.suggestions.addEventListener("click", (event) => {
      const item = event.target.closest(".suggestion");
      if (item) this.openArticle(item.dataset.title);
    });

    // Result cards (delegated, so cards rendered later work too)
    this.ui.resultsGrid.addEventListener("click", (event) => {
      const card = event.target.closest(".card");
      if (card) this.openArticle(card.dataset.title);
    });

    // Keyboard support for the cards
    this.ui.resultsGrid.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const card = event.target.closest(".card");
      if (!card) return;
      event.preventDefault();
      this.openArticle(card.dataset.title);
    });

    this.ui.backButton.addEventListener("click", () => this.backToResults());

    // Close the suggestion box when clicking outside the search field
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".search__field")) this.ui.hideSuggestions();
    });

    this.ui.input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.ui.hideSuggestions();
    });
  }

  onInput() {
    const query = this.ui.query;
    this.ui.clearValidation();

    if (query.length < MIN_QUERY_LENGTH) {
      this.ui.hideSuggestions();
      return;
    }
    this.requestSuggestions(query);
  }

  async loadSuggestions(query) {
    // Drop the previous in-flight suggestion request: only the latest matters.
    if (this.suggestController) this.suggestController.abort();
    this.suggestController = new AbortController();

    try {
      const results = await this.api.search(query, {
        limit: SUGGESTION_LIMIT,
        signal: this.suggestController.signal,
      });
      // Ignore a late response for a query the user has already moved past.
      if (this.ui.query !== query) return;
      this.ui.renderSuggestions(results);
    } catch (error) {
      if (error.name === "AbortError") return;
      // A failed suggestion is not worth an error banner — it is a background
      // convenience, and the Search button still gives full feedback.
      this.ui.hideSuggestions();
    }
  }

  async runSearch(query) {
    this.ui.hideSuggestions();
    this.ui.clearError();

    if (query.length < MIN_QUERY_LENGTH) {
      this.ui.showValidation(`Please enter at least ${MIN_QUERY_LENGTH} characters to search.`);
      return;
    }
    this.ui.clearValidation();

    if (this.searchController) this.searchController.abort();
    const controller = new AbortController();
    this.searchController = controller;

    this.ui.showLoading("Searching Wikipedia…");
    try {
      const results = await this.api.search(query, {
        limit: SEARCH_LIMIT,
        signal: controller.signal,
      });

      this.state = { query, results, scrollY: 0, hasResults: true };
      this.ui.renderResults(results, query);
    } catch (error) {
      if (error.name === "AbortError") return;
      this.ui.showError(error.message);
    } finally {
      // Only the newest request may clear the loader: an aborted one must not
      // hide the spinner that the search which replaced it is still showing.
      if (this.searchController === controller) this.ui.hideLoading();
    }
  }

  async openArticle(title) {
    this.ui.hideSuggestions();
    this.ui.clearError();

    // An article can be opened straight from a suggestion, before any search has
    // run. Remember the query so "Back to results" still has something to show.
    if (!this.state.hasResults) this.state.query = this.ui.query;

    // Remember where the user was so Back can put them right back.
    this.state.scrollY = window.scrollY;

    if (this.articleController) this.articleController.abort();
    const controller = new AbortController();
    this.articleController = controller;

    this.ui.showLoading("Loading article…");
    try {
      const article = await this.api.getArticle(title, { signal: controller.signal });
      this.ui.renderArticle(article);
      this.ui.showArticleView();
      window.scrollTo({ top: 0 });
    } catch (error) {
      if (error.name === "AbortError") return;
      this.ui.showError(error.message);
    } finally {
      if (this.articleController === controller) this.ui.hideLoading();
    }
  }

  async backToResults() {
    this.ui.clearError();

    // The results DOM was never torn down, so showing it again restores the
    // exact list; only the scroll position needs putting back.
    if (this.state.hasResults) {
      this.ui.showResultsView();
      window.scrollTo({ top: this.state.scrollY });
      return;
    }

    // Reached the article from a suggestion without searching first — fetch the
    // results for that query now so Back still lands on a real list.
    if (this.state.query.length >= MIN_QUERY_LENGTH) {
      this.ui.articleView.hidden = true;
      await this.runSearch(this.state.query);
      return;
    }

    this.ui.articleView.hidden = true;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const app = new App(new WikipediaAPI(), new UI());
  app.init();
});
