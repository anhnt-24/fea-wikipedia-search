"use strict";

/**
 * Everything that touches the DOM lives here. This layer never calls the API:
 * it renders the data it is handed and reports user intent back through the
 * callbacks the controller registers.
 */
class UI {
  constructor() {
    this.form = document.querySelector("#searchForm");
    this.input = document.querySelector("#searchInput");
    this.searchButton = document.querySelector("#searchButton");
    this.suggestions = document.querySelector("#suggestions");
    this.validation = document.querySelector("#validation");

    this.loader = document.querySelector("#loader");
    this.loaderText = document.querySelector("#loaderText");
    this.error = document.querySelector("#error");

    this.resultsView = document.querySelector("#resultsView");
    this.resultsGrid = document.querySelector("#resultsGrid");
    this.resultsMeta = document.querySelector("#resultsMeta");

    this.articleView = document.querySelector("#articleView");
    this.articleCard = document.querySelector("#articleCard");
    this.backButton = document.querySelector("#backButton");
  }

  get query() {
    return this.input.value.trim();
  }

  clearInput() {
    this.input.value = "";
  }

  /* ------------------------------ states ------------------------------ */

  showLoading(text = "Loading…") {
    this.loaderText.textContent = text;
    this.loader.hidden = false;
    this.searchButton.disabled = true;
  }

  hideLoading() {
    this.loader.hidden = true;
    this.searchButton.disabled = false;
  }

  showError(message) {
    this.error.textContent = message;
    this.error.hidden = false;
  }

  clearError() {
    this.error.hidden = true;
    this.error.textContent = "";
  }

  showValidation(message) {
    this.validation.textContent = message;
    this.validation.hidden = false;
  }

  clearValidation() {
    this.validation.hidden = true;
    this.validation.textContent = "";
  }

  /* ---------------------------- suggestions ---------------------------- */

  renderSuggestions(items) {
    this.suggestions.innerHTML = "";

    if (!items.length) {
      this.hideSuggestions();
      return;
    }

    items.forEach((item) => {
      const li = document.createElement("li");
      li.className = "suggestion";
      li.setAttribute("role", "option");
      li.dataset.title = item.title;

      const title = document.createElement("p");
      title.className = "suggestion__title";
      title.textContent = item.title;

      const excerpt = document.createElement("p");
      excerpt.className = "suggestion__excerpt";
      excerpt.textContent = UI.truncate(item.extract, 110);

      li.append(title, excerpt);
      this.suggestions.appendChild(li);
    });

    this.suggestions.hidden = false;
  }

  hideSuggestions() {
    this.suggestions.hidden = true;
    this.suggestions.innerHTML = "";
  }

  /* ------------------------------ results ------------------------------ */

  renderResults(results, query) {
    this.resultsGrid.innerHTML = "";

    if (!results.length) {
      this.resultsMeta.textContent = `No articles found for “${query}”. Try a different search.`;
      this.showResultsView();
      return;
    }

    this.resultsMeta.textContent =
      `${results.length} result${results.length === 1 ? "" : "s"} for “${query}”`;

    const fragment = document.createDocumentFragment();
    results.forEach((result) => fragment.appendChild(this.buildCard(result)));
    this.resultsGrid.appendChild(fragment);

    this.showResultsView();
  }

  buildCard(result) {
    const card = document.createElement("article");
    card.className = "card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.dataset.title = result.title;

    // Thumbnails are optional — fall back to a placeholder so the grid keeps
    // an even rhythm instead of collapsing rows.
    if (result.thumbnail) {
      const img = document.createElement("img");
      img.className = "card__image";
      img.src = result.thumbnail;
      img.alt = result.title;
      img.loading = "lazy";
      card.appendChild(img);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "card__image card__image--empty";
      placeholder.textContent = "No image";
      card.appendChild(placeholder);
    }

    const body = document.createElement("div");
    body.className = "card__body";

    const title = document.createElement("h3");
    title.className = "card__title";
    title.textContent = result.title;

    const excerpt = document.createElement("p");
    excerpt.className = "card__excerpt";
    excerpt.textContent = UI.truncate(result.extract, 160);

    body.append(title, excerpt);
    card.appendChild(body);
    return card;
  }

  /* ------------------------------ article ------------------------------ */

  renderArticle(article) {
    this.articleCard.innerHTML = "";

    const title = document.createElement("h2");
    title.className = "article__title";
    title.textContent = article.title;
    this.articleCard.appendChild(title);

    if (article.thumbnail) {
      const img = document.createElement("img");
      img.className = "article__image";
      img.src = article.thumbnail;
      img.alt = article.title;
      this.articleCard.appendChild(img);
    }

    const body = document.createElement("div");
    body.className = "article__content";
    // The extract is Wikipedia's own sanitised HTML; scripts are stripped as a
    // defensive measure before it is inserted.
    body.innerHTML = UI.stripScripts(article.extract);
    this.articleCard.appendChild(body);

    if (article.url) {
      const link = document.createElement("a");
      link.className = "article__link";
      link.href = article.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Read the full article on Wikipedia →";
      this.articleCard.appendChild(link);
    }
  }

  /* ------------------------------- views ------------------------------- */

  showResultsView() {
    this.articleView.hidden = true;
    this.resultsView.hidden = false;
  }

  showArticleView() {
    this.resultsView.hidden = true;
    this.articleView.hidden = false;
  }

  /* ------------------------------ helpers ------------------------------ */

  static truncate(text, max) {
    if (!text) return "";
    const clean = text.trim();
    return clean.length <= max ? clean : `${clean.slice(0, max).trimEnd()}…`;
  }

  static stripScripts(html) {
    const template = document.createElement("template");
    template.innerHTML = html;
    template.content.querySelectorAll("script, style").forEach((node) => node.remove());
    return template.innerHTML;
  }
}
