# Paginated Product Browser

A coding-challenge solution that displays products from DummyJSON in simple cards. It loads up to 10 products at a time, appends additional pages with **Load More**, and provides loading and error states with retry.

## Requirements and stack

- Node.js 22.12+ (or 20.19+) and npm
- React 19, TypeScript, and Vite (Rolldown variant), with plain CSS
- ESLint for linting; Vitest, React Testing Library, and jsdom for tests
- Internet access to DummyJSON when running the app; tests mock the API

## Commands

```sh
npm ci
npm run dev       # Start the development server
npm run build     # Type-check and create the production bundle
npm run preview   # Serve the production bundle after building
npm run lint
npm test          # Run tests once
```

## Pagination

The `useProducts` hook requests `https://dummyjson.com/products?limit=10&skip=0` initially. After each successful response, it appends the products and advances the next offset by the number returned. Failed requests leave the offset unchanged, so Retry requests the same page, including page zero. An in-flight guard prevents overlapping requests, and the API's `total` disables further loading once all products have been loaded.

Tests cover initial loading, appending pages, initial HTTP/network failures and retry, later-page failure and retry, overlapping requests, and final-page states. This remains a small coding-challenge application: it depends on DummyJSON's response shape and does not provide production features such as caching or offline support.
