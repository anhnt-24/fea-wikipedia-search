# Wikipedia Search

Assignment FEA — a Wikipedia search application built with **vanilla JavaScript**. No frameworks, no build step.

**Live demo:** https://anhnt-24.github.io/fea-wikipedia-search/

## Features

**Search**
- Input validation — a search needs at least **3 characters**
- Suggestion box showing the top **3 matches**, fired after a **500 ms debounce**
- Results shown in a responsive **grid** with thumbnails and intro excerpts
- Falls back to a placeholder when an article has no thumbnail

**Article**
- Click any result (or suggestion) to read the full article with its image
- **Back to results** returns to the previous list, preserving results and scroll position
- Link out to the canonical article on Wikipedia

**Interface**
- Loading state for every API call
- Error messages for network failures, rate limiting and missing articles
- Responsive from mobile to desktop

## Structure

```
wikipedia-search/
├── index.html
├── css/style.css
└── js/
    ├── api.js    WikipediaAPI — all API access, no DOM
    ├── ui.js     UI — all DOM rendering, no fetch
    └── app.js    App — controller: state, events, debounce
```

API logic and UI logic are kept in separate layers: `api.js` returns plain data and
never touches the DOM, `ui.js` renders data and never calls `fetch`, and `app.js`
wires the two together and owns the application state.

## Implementation notes

- **ES6+** throughout: classes, static fields, `async`/`await`, destructuring, template literals, optional parameters.
- **Request cancellation** — each search and each suggestion lookup runs under its own `AbortController`, so a slow response can never overwrite a newer one, and a stale suggestion can't cancel a real search.
- **Relevance order** — the API returns `query.pages` keyed by page id (unordered), so results are sorted by the `index` field to preserve Wikipedia's ranking.
- **Error handling** — every failure is normalised into a `WikipediaApiError` carrying a `kind` (`network`, `rate-limit`, `http`, `parse`, `api`, `not-found`), so the UI reacts to the type of failure rather than matching message strings. HTTP 429 is surfaced as a rate-limit message.
- **State on back** — the results DOM is never torn down, so returning from an article restores the exact list without re-fetching; only the scroll offset is restored.
- Suggestion failures stay silent (no error banner) — they're a background convenience, and the Search button still reports errors properly.

## API endpoints used

Base: `https://en.wikipedia.org/w/api.php`

Search:
```
?action=query&generator=search&gsrsearch={QUERY}&gsrlimit=20
&prop=pageimages|extracts&exintro&explaintext&exlimit=max&format=json&origin=*
```

Article:
```
?action=query&titles={TITLE}&prop=extracts|pageimages|info
&pithumbsize=400&inprop=url&redirects=&format=json&origin=*
```

## Running locally

Open `index.html` in a browser — plain scripts are used (not ES modules) so it works
straight from `file://` with no server needed.
