LMWTFY
======

Let Me Wikipedia That For You

A Let Me Google That For You clone by Joe Glombek

Live at http://lmwtfy.joe.gl

Development
-----------

Plain HTML, CSS and JavaScript: no dependencies and no build step. Serve the folder with any static web server, for example:

    python3 -m http.server

* `/` creates a link, suggesting Wikipedia articles as you type
* `/?q=search+term` types out the search term, then redirects to the Wikipedia article with that title, or to Wikipedia's search results if there isn't one
* `/?q=search+term#noRedirect` does the same without redirecting

Suggestions come from English Wikipedia's public [title search API](https://www.mediawiki.org/wiki/API:REST_API/Reference#Search_titles). What is typed is sent to Wikipedia, without cookies, only when creating a link; the page says so below the search box. If the API can't be reached, the form works without suggestions.

The globe and wordmark in `images/` come from [wikipedia.org](https://www.wikipedia.org) and are trademarks of the Wikimedia Foundation.
