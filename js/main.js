(function () {
  'use strict';

  // Milliseconds
  var START_DELAY = 1000;
  var TYPING_DELAY = 500;
  var REDIRECT_DELAY = 2000;
  var NO_REDIRECT = '#noRedirect';

  var form = document.getElementById('search-form');
  var search = document.getElementById('search');

  var query = getQuery();
  if (query) {
    run(query);
  } else {
    setup();
  }

  /** Create mode: turn a search term into a link to share. */
  function setup() {
    var showStep = useSteps('setup-steps');
    var link = document.getElementById('link');
    var share = document.getElementById('share');
    var status = document.getElementById('status');

    showStep(1);
    search.addEventListener('focus', function () { showStep(2); });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var phrase = search.value;
      window.plausible('Generate', { props: { phrase: phrase } });
      showStep(3);
      link.value = buildLink(phrase);
      form.hidden = true;
      document.getElementById('result').hidden = false;
      link.focus();
      link.select();
    });

    document.getElementById('copy').addEventListener('click', function () {
      copy(link).then(function () {
        status.textContent = 'Link copied!';
      }, function () {
        link.focus();
        link.select();
        status.textContent = 'Couldn’t copy automatically. Please copy the selected link.';
      });
    });

    // Only offered where the browser has a native share sheet.
    if (navigator.share) {
      share.hidden = false;
      share.addEventListener('click', function () {
        navigator.share({ title: 'Let me Wikipedia that for you', url: link.value }).catch(function (error) {
          if (error.name !== 'AbortError') {
            status.textContent = 'Couldn’t share the link. Try copying it instead.';
          }
        });
      });
    }
  }

  /** Demonstration mode: type the term out, then go to Wikipedia. */
  function run(phrase) {
    var showStep = useSteps('run-steps');
    var characters = Array.from(phrase);
    var timer;

    document.title = phrase + ' - LMWTFY';
    window.plausible('View', { props: { phrase: phrase } });
    showStep(1);
    search.readOnly = true;
    search.value = '';
    timer = setTimeout(type, START_DELAY, 0);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      clearTimeout(timer);
      search.value = phrase;
      showStep(3);
      timer = setTimeout(goToWikipedia, REDIRECT_DELAY, phrase);
    });

    function type(index) {
      if (index < characters.length) {
        showStep(2);
        search.value += characters[index];
        timer = setTimeout(type, TYPING_DELAY, index + 1);
        return;
      }
      showStep(3);
      if (window.location.hash !== NO_REDIRECT) {
        timer = setTimeout(goToWikipedia, REDIRECT_DELAY, phrase);
      }
    }
  }

  function goToWikipedia(phrase) {
    // Mark this history entry so the Back button doesn't redirect straight away again.
    window.history.replaceState(null, '', NO_REDIRECT);
    window.location.assign(wikipediaUrl(phrase));
  }

  function useSteps(id) {
    var list = document.getElementById(id);
    list.hidden = false;
    return function (number) {
      list.children[number - 1].classList.add('visible');
    };
  }

  function getQuery() {
    var match = /[?&]q=([^&#]*)/.exec(window.location.search);
    if (!match) {
      return '';
    }
    var value = match[1].replace(/\+/g, ' ');
    try {
      value = decodeURIComponent(value);
    } catch (error) {
      // Links made by the original site used escape(), e.g. caf%E9 or %u732B,
      // which decodeURIComponent rejects. The unescape() below handles those.
    }
    // The original site always decoded twice, so double-encoded links work too.
    return unescape(value);
  }

  function buildLink(phrase) {
    // Also encode punctuation that chat apps tend to cut off the end of links, e.g. "Alien_(film)".
    var value = encodeURIComponent(phrase).replace(/[!'()*]/g, function (character) {
      return '%' + character.charCodeAt(0).toString(16).toUpperCase();
    });
    return window.location.origin + window.location.pathname + '?q=' + value;
  }

  function wikipediaUrl(phrase) {
    // "Go" opens the article (or subpage, namespace or "#section") if the title matches,
    // and shows search results if not.
    return 'https://en.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(phrase.trim()) + '&go=Go';
  }

  function copy(input) {
    if (navigator.clipboard) {
      return navigator.clipboard.writeText(input.value);
    }
    // The Clipboard API is unavailable over plain HTTP.
    input.focus();
    input.select();
    return document.execCommand('copy') ? Promise.resolve() : Promise.reject();
  }
})();
