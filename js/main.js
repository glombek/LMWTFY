(function () {
  'use strict';

  // Milliseconds
  var START_DELAY = 1000;
  var TYPING_DELAY = 500;
  var MAX_TYPING_DURATION = 5000;
  var REDIRECT_DELAY = 2000;
  var SUGGESTION_DELAY = 200;
  var MAX_SUGGESTIONS = 6;
  var NO_REDIRECT = '#noRedirect';
  var DEFAULT_LANGUAGE = 'en';

  var form = document.getElementById('search-form');
  var search = document.getElementById('search');
  var language = document.getElementById('language');
  var picker = document.getElementById('language-picker');

  setLanguage(getLanguage());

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
    var privacy = document.getElementById('privacy');

    showStep(1);
    privacy.hidden = false;
    language.hidden = false;
    picker.addEventListener('change', function () { setLanguage(picker.value); });
    suggestArticles();
    search.addEventListener('focus', function () { showStep(2); });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var phrase = search.value;
      window.plausible('Generate', { props: { phrase: phrase } });
      showStep(3);
      link.value = buildLink(phrase, picker.value);
      form.hidden = true;
      privacy.hidden = true;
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

  /**
   * Suggest Wikipedia articles in the search box, following the ARIA combobox pattern:
   * https://www.w3.org/WAI/ARIA/apg/patterns/combobox/
   */
  function suggestArticles() {
    var list = document.getElementById('suggestions');
    // Android keyboards compose every word, even in English, so waiting for the end
    // of the composition there would mean no suggestions until a space is typed.
    var ignoreComposition = /Android/.test(navigator.userAgent);
    var active = -1;
    var lastTerm = '';
    var timer;
    var request;

    search.setAttribute('role', 'combobox');
    search.setAttribute('aria-autocomplete', 'list');
    search.setAttribute('aria-controls', 'suggestions');
    search.setAttribute('aria-expanded', 'false');
    search.setAttribute('aria-describedby', 'privacy');

    search.addEventListener('input', function (event) {
      if (event.isComposing && !ignoreComposition) {
        close();
      } else {
        update();
      }
    });
    search.addEventListener('compositionend', update);
    search.addEventListener('keydown', onKeyDown);
    search.addEventListener('blur', close);
    // Suggest articles in the new language, or if the picker took the focus, once back in
    // the search box. Moving there from here would interrupt choosing with the arrow keys.
    picker.addEventListener('change', function () {
      close();
      lastTerm = null;
      update();
    });
    search.addEventListener('focus', function () {
      if (lastTerm === null) {
        update();
      }
    });
    form.addEventListener('submit', close);

    // Keep focus in the search box, as losing it closes the list before the click.
    list.addEventListener('mousedown', function (event) { event.preventDefault(); });
    list.addEventListener('click', function (event) {
      var option = event.target.closest('li');
      if (option) {
        choose(option);
      }
    });

    function update() {
      var term = search.value.trim();
      setActive(-1);
      // A composition can end after leaving the box or choosing a suggestion,
      // neither of which should open the list again.
      if (term === lastTerm || document.activeElement !== search) {
        return;
      }
      lastTerm = term;
      if (term) {
        cancel();
        timer = setTimeout(load, SUGGESTION_DELAY, term);
      } else {
        close();
      }
    }

    function load(term) {
      var current = new AbortController();
      cancel();
      request = current;
      fetch(wikipediaOrigin(picker.value) + '/w/rest.php/v1/search/title?limit=' + MAX_SUGGESTIONS + '&q=' + encodeURIComponent(term), {
        credentials: 'omit',
        signal: current.signal
      }).then(function (response) {
        if (!response.ok) {
          throw new Error(response.status);
        }
        return response.json();
      }).then(function (result) {
        if (request === current) {
          show(result.pages);
        }
      }).catch(function () {
        // Suggestions are a bonus: without them, the form still works.
        if (request === current) {
          close();
        }
      });
    }

    function cancel() {
      clearTimeout(timer);
      if (request) {
        request.abort();
        request = null;
      }
    }

    function show(pages) {
      var edition = picker.selectedOptions[0];
      close();
      pages.forEach(function (page, index) {
        var option = document.createElement('li');
        option.id = 'suggestion-' + index;
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', 'false');
        option.lang = edition.lang;
        option.dir = edition.dir;
        option.appendChild(createText('suggestion-title', page.title));
        if (page.description) {
          option.appendChild(createText('suggestion-description', page.description));
        }
        list.appendChild(option);
      });
      list.hidden = !pages.length;
      search.setAttribute('aria-expanded', String(!list.hidden));
    }

    function close() {
      cancel();
      setActive(-1);
      list.hidden = true;
      list.textContent = '';
      search.setAttribute('aria-expanded', 'false');
    }

    function choose(option) {
      search.value = lastTerm = option.firstChild.textContent;
      close();
    }

    function onKeyDown(event) {
      // While composing, these keys belong to the input method. Safari only says so with 229.
      if (event.isComposing || event.keyCode === 229) {
        return;
      }
      if (list.hidden) {
        if (event.key === 'ArrowDown' && search.value.trim()) {
          event.preventDefault();
          load(search.value.trim());
        }
        return;
      }
      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault();
          move(1);
          break;
        case 'ArrowUp':
          event.preventDefault();
          move(-1);
          break;
        case 'Enter':
          if (active >= 0) {
            event.preventDefault();
            choose(list.children[active]);
          }
          break;
        case 'Escape':
          // Otherwise some browsers also clear the search box.
          event.preventDefault();
          close();
          break;
        case 'ArrowLeft':
        case 'ArrowRight':
        case 'Home':
        case 'End':
          setActive(-1);
          break;
      }
    }

    /** Move through the suggestions and, between the last and the first, back to the typed text. */
    function move(step) {
      var stops = list.children.length + 1;
      // Don't let a late response swap the list while someone is choosing from it.
      cancel();
      setActive((active + 1 + step + stops) % stops - 1);
    }

    function setActive(index) {
      if (active >= 0) {
        list.children[active].setAttribute('aria-selected', 'false');
        search.removeAttribute('aria-activedescendant');
      }
      active = index;
      if (active >= 0) {
        list.children[active].setAttribute('aria-selected', 'true');
        list.children[active].scrollIntoView({ block: 'nearest' });
        search.setAttribute('aria-activedescendant', list.children[active].id);
      }
    }
  }

  function createText(className, text) {
    var element = document.createElement('span');
    element.className = className;
    element.textContent = text;
    return element;
  }

  /** Demonstration mode: type the term out, then go to Wikipedia. */
  function run(phrase) {
    var showStep = useSteps('run-steps');
    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // With reduced motion, the whole phrase appears at once, as if it were one character.
    var characters = reduceMotion ? [phrase] : Array.from(phrase);
    var typingDelay = Math.min(TYPING_DELAY, MAX_TYPING_DURATION / characters.length);
    var timer;

    document.title = phrase + ' - LMWTFY';
    window.plausible('View', { props: { phrase: phrase } });
    showStep(1);
    search.readOnly = true;
    search.value = '';
    picker.disabled = true;
    language.hidden = picker.value === DEFAULT_LANGUAGE;
    timer = setTimeout(function () {
      type(0, performance.now());
    }, START_DELAY);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      clearTimeout(timer);
      search.value = phrase;
      showStep(3);
      timer = setTimeout(goToWikipedia, REDIRECT_DELAY, phrase);
    });

    function type(typed, startTime) {
      if (typed < characters.length) {
        showStep(2);
        // Browsers can run timers later than asked, so go by the clock and catch up
        // by typing several characters at once if need be.
        var elapsed = performance.now() - startTime;
        typed = Math.min(Math.floor(elapsed / typingDelay) + 1, characters.length);
        search.value = characters.slice(0, typed).join('');
        timer = setTimeout(type, Math.ceil(typed * typingDelay - elapsed), typed, startTime);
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
    window.location.assign(wikipediaUrl(phrase, picker.value));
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

  /**
   * The language becomes part of a hostname, so anything but an exact match with
   * a language in the picker is ignored, or links could lead to other websites.
   */
  function getLanguage() {
    var match = /(?:^\?|&)lang=([^&]*)/.exec(window.location.search);
    var known = match && Array.from(picker.options).some(function (option) {
      return option.value === match[1];
    });
    return known ? match[1] : DEFAULT_LANGUAGE;
  }

  function setLanguage(code) {
    picker.value = code;
    document.getElementById('language-code').textContent = code;
  }

  function buildLink(phrase, code) {
    // Also encode punctuation that chat apps tend to cut off the end of links, e.g. "Alien_(film)".
    var value = encodeURIComponent(phrase).replace(/[!'()*]/g, function (character) {
      return '%' + character.charCodeAt(0).toString(16).toUpperCase();
    });
    return window.location.origin + window.location.pathname + '?q=' + value +
      (code === DEFAULT_LANGUAGE ? '' : '&lang=' + code);
  }

  function wikipediaOrigin(code) {
    return 'https://' + code + '.wikipedia.org';
  }

  function wikipediaUrl(phrase, code) {
    // "Go" opens the article (or subpage, namespace or "#section") if the title matches,
    // and shows search results if not.
    return wikipediaOrigin(code) + '/wiki/Special:Search?search=' + encodeURIComponent(phrase.trim()) + '&go=Go';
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
