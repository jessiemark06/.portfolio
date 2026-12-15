const sidebar = document.querySelector('#site-sidebar');
const pageMain = document.querySelector('.page-main');
let sidebarLoaded = false;
let navigationController;
let sectionTrackingFrame = 0;
let revealObserver;
let projectDialog;

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';

  document.querySelectorAll('.theme-toggle').forEach((themeToggle) => {
    themeToggle.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    themeToggle.setAttribute('aria-pressed', String(isDark));
  });
}

function animateHeroTitle(container) {
  const title = container.querySelector('#page-title');
  const text = title?.querySelector('.hero-title-text');

  if (!text || text.dataset.typed || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  const fullText = text.textContent;
  if (!fullText) {
    return;
  }

  text.dataset.typed = 'true';
  text.textContent = '';
  title.classList.add('is-typing');

  let visibleCharacters = 0;
  let direction = 1;
  const typeNextCharacter = () => {
    if (!title.isConnected) {
      return;
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      text.textContent = fullText;
      title.classList.remove('is-typing');
      return;
    }

    if (direction > 0 && visibleCharacters === fullText.length) {
      direction = -1;
      window.setTimeout(typeNextCharacter, 1200);
      return;
    }

    if (direction < 0 && visibleCharacters === 0) {
      direction = 1;
      window.setTimeout(typeNextCharacter, 450);
      return;
    }

    visibleCharacters += direction;
    text.textContent = fullText.slice(0, visibleCharacters);

    window.setTimeout(typeNextCharacter, direction > 0 ? 80 : 45);
  };

  window.setTimeout(typeNextCharacter, 120);
}

function updateMenuAccessibility() {
  const menuContainer = sidebar.querySelector('.sidebar');
  const menuToggle = sidebar.querySelector('.menu-toggle');
  const navPanel = sidebar.querySelector('.nav-panel');

  if (!menuContainer || !menuToggle || !navPanel) {
    return;
  }

  const isMobile = window.matchMedia('(max-width: 1050px)').matches;
  const isOpen = isMobile && menuContainer.classList.contains('is-menu-open');
  navPanel.inert = isMobile && !isOpen;
  navPanel.setAttribute('aria-hidden', String(isMobile && !isOpen));
  if (isOpen) {
    navPanel.setAttribute('role', 'dialog');
    navPanel.setAttribute('aria-modal', 'true');
    navPanel.setAttribute('aria-label', 'Navigation menu');
  } else {
    navPanel.removeAttribute('role');
    navPanel.removeAttribute('aria-modal');
    navPanel.removeAttribute('aria-label');
  }
  menuToggle.setAttribute('aria-expanded', String(isOpen));
  menuToggle.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
  document.body.classList.toggle('menu-open', isOpen);
}

function setMenuOpen(isOpen, restoreFocus = false) {
  const menuContainer = sidebar.querySelector('.sidebar');
  if (!menuContainer) {
    return;
  }

  menuContainer.classList.toggle('is-menu-open', isOpen);
  updateMenuAccessibility();

  if (isOpen) {
    sidebar.querySelector('.side-nav a')?.focus();
  } else if (restoreFocus) {
    sidebar.querySelector('.menu-toggle')?.focus();
  }
}

async function loadSidebar() {
  try {
    const response = await fetch('sidebar.html');
    if (!response.ok) {
      throw new Error(`Sidebar request failed with status ${response.status}`);
    }

    sidebar.innerHTML = await response.text();
    sidebarLoaded = true;
    sidebar.setAttribute('aria-busy', 'false');
    updateMenuAccessibility();
    updateActiveNavigation();
    scheduleActiveSectionUpdate();
    applyTheme(document.documentElement.dataset.theme);
  } catch (error) {
    console.error('Unable to load the portfolio sidebar.', error);
    sidebar.setAttribute('aria-busy', 'false');
    sidebar.setAttribute('role', 'alert');
    sidebar.textContent = 'Navigation could not be loaded. Use your browser controls or reload the page.';
  }
}

function updateActiveNavigation(sectionId) {
  const isHomePage = (window.location.pathname.split('/').pop() || 'index.html') === 'index.html';
  const activeSection = sectionId || (isHomePage ? window.location.hash.slice(1) || 'home' : '');
  const currentNavigationSection = activeSection === 'about' ? 'home' : activeSection;

  sidebar.querySelectorAll('.side-nav a').forEach((link) => {
    const isCurrentSection = Boolean(currentNavigationSection) && new URL(link.href).hash.slice(1) === currentNavigationSection;
    link.classList.toggle('active', isCurrentSection);

    if (isCurrentSection) {
      link.setAttribute('aria-current', 'location');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function scheduleActiveSectionUpdate() {
  if ((window.location.pathname.split('/').pop() || 'index.html') !== 'index.html') {
    return;
  }

  if (sectionTrackingFrame) {
    return;
  }

  sectionTrackingFrame = window.requestAnimationFrame(() => {
    sectionTrackingFrame = 0;
    const activationLine = sidebar.getBoundingClientRect().height + 42;
    const positions = [...document.querySelectorAll('[data-nav-section]')].map((section) => ({
      section,
      rect: section.getBoundingClientRect()
    }));
    const activeSection = positions
      .filter(({ rect }) => rect.top <= activationLine && rect.bottom > activationLine)
      .sort((first, second) => second.rect.top - first.rect.top)[0]
      || positions
        .filter(({ rect }) => rect.top > activationLine)
        .sort((first, second) => first.rect.top - second.rect.top)[0];

    if (activeSection) {
      updateActiveNavigation(activeSection.section.id);
    }
  });
}

function observeSectionEntrances() {
  revealObserver?.disconnect();

  if (!('IntersectionObserver' in window)) {
    return;
  }

  revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -12% 0px' });

  document.querySelectorAll(
    '.about-section, .portfolio-section, .timeline-item, .project-item, .stack-groups > article, .contact-row'
  ).forEach((target) => {
    target.classList.add('scroll-reveal');
    revealObserver.observe(target);
  });
}

function prepareTimeline(container) {
  container.querySelectorAll('.timeline-card').forEach((card) => {
    if (card.dataset.revealReady) {
      return;
    }

    card.dataset.revealReady = 'true';
    const timelineItem = card.closest('.timeline-item');
    const timelineSection = card.closest('.portfolio-section');
    let previewed = false;
    let pointerPreview = false;

    const setCardOpen = (isOpen) => {
      if (isOpen) {
        timelineSection?.querySelectorAll('.timeline-card[open]').forEach((openCard) => {
          if (openCard !== card) {
            openCard.open = false;
            openCard.closest('.timeline-item')?.classList.remove('is-expanded');
          }
        });
      }

      card.open = isOpen;
      timelineItem?.classList.toggle('is-expanded', isOpen);
      timelineSection?.classList.toggle(
        'has-open-timeline',
        Boolean(timelineSection.querySelector('.timeline-card[open]'))
      );
    };

    const showPreview = () => {
      if (!card.open) {
        setCardOpen(true);
        previewed = true;
      }
    };

    const closePreview = () => {
      if (previewed && !card.matches(':focus-within')) {
        setCardOpen(false);
        previewed = false;
      }
    };

    card.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
        pointerPreview = true;
        showPreview();
      }
    });
    card.addEventListener('pointerleave', () => {
      if (pointerPreview) {
        pointerPreview = false;
        if (previewed) {
          setCardOpen(false);
          previewed = false;
        }
      } else {
        closePreview();
      }
    });
    card.addEventListener('focusin', showPreview);
    card.addEventListener('focusout', (event) => {
      if (!card.contains(event.relatedTarget)) {
        closePreview();
      }
    });
    card.addEventListener('click', (event) => {
      if (!event.target.closest('summary')) {
        return;
      }

      event.preventDefault();
      if (card.open && previewed) {
        if (!pointerPreview) {
          previewed = false;
        }
        return;
      }

      setCardOpen(!card.open);
      previewed = false;
    });
  });
}

function createProjectDialog() {
  if (projectDialog) {
    return projectDialog;
  }

  projectDialog = document.createElement('dialog');
  projectDialog.className = 'project-dialog';
  projectDialog.setAttribute('aria-labelledby', 'project-dialog-title');

  const content = document.createElement('div');
  content.className = 'project-dialog-content';

  const closeButton = document.createElement('button');
  closeButton.className = 'project-dialog-close';
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', 'Close project details');
  closeButton.textContent = '×';

  projectDialog.append(closeButton, content);
  projectDialog.addEventListener('click', (event) => {
    if (event.target === projectDialog || event.target.closest('.project-dialog-close')) {
      projectDialog.close();
    }
  });
  document.body.append(projectDialog);

  return projectDialog;
}

function prepareProjectCards(container) {
  const imagePreviews = new Map(
    [...container.querySelectorAll('.lightbox')].map((lightbox) => [
      `#${lightbox.id}`,
      lightbox.querySelector('img')
    ])
  );

  container.querySelectorAll('.project-item').forEach((project) => {
    const heading = project.querySelector('.project-heading');
    const title = heading?.querySelector('strong');
    const context = heading?.querySelector('.project-context');
    const description = project.querySelector(':scope > span');
    const stack = project.querySelector('.project-stack');

    if (!title || !description || !stack || project.querySelector('.project-card-trigger')) {
      return;
    }

    const imageLink = project.querySelector('.project-actions a[href^="#"]');
    const image = imageLink ? imagePreviews.get(imageLink.getAttribute('href')) : null;
    const trigger = document.createElement('button');
    trigger.className = 'project-card-trigger';
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'dialog');

    const thumbnail = document.createElement('span');
    thumbnail.className = 'project-thumbnail';
    if (image) {
      const thumbnailImage = image.cloneNode();
      thumbnailImage.dataset.fullAlt = image.alt;
      thumbnailImage.alt = '';
      thumbnailImage.loading = 'lazy';
      thumbnail.append(thumbnailImage);
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'project-thumbnail-placeholder';
      placeholder.textContent = title.textContent.trim();
      thumbnail.append(placeholder);
    }

    const cardCopy = document.createElement('span');
    cardCopy.className = 'project-card-copy';
    if (context) {
      cardCopy.append(context);
    }
    cardCopy.append(title);

    const summary = document.createElement('span');
    summary.className = 'project-summary';
    const descriptionText = description.textContent.trim();
    summary.textContent = descriptionText.length > 145
      ? `${descriptionText.slice(0, 142).trimEnd()}…`
      : descriptionText;
    cardCopy.append(summary);

    const prompt = document.createElement('span');
    prompt.className = 'project-card-prompt';
    prompt.textContent = 'View project details';
    cardCopy.append(prompt);
    trigger.append(thumbnail, cardCopy);

    const details = document.createElement('div');
    details.className = 'project-details';
    details.hidden = true;
    details.append(description, stack);
    project.replaceChildren(trigger, details);
  });

  container.querySelectorAll('.lightbox').forEach((lightbox) => lightbox.remove());
}

function openProjectDialog(trigger) {
  const project = trigger.closest('.project-item');
  const dialog = createProjectDialog();
  const content = dialog.querySelector('.project-dialog-content');
  const title = project.querySelector('.project-card-copy > strong');
  const context = project.querySelector('.project-context');
  const thumbnailImage = project.querySelector('.project-thumbnail img');
  const details = project.querySelector('.project-details');

  content.replaceChildren();

  const heading = document.createElement('div');
  heading.className = 'project-dialog-heading';
  if (context) {
    const contextCopy = document.createElement('p');
    contextCopy.className = 'project-context';
    contextCopy.textContent = context.textContent;
    heading.append(contextCopy);
  }

  const dialogTitle = document.createElement('h2');
  dialogTitle.id = 'project-dialog-title';
  dialogTitle.textContent = title.textContent;
  heading.append(dialogTitle);
  content.append(heading);

  if (thumbnailImage) {
    const fullImage = thumbnailImage.cloneNode();
    fullImage.alt = thumbnailImage.dataset.fullAlt || title.textContent;
    fullImage.removeAttribute('loading');
    fullImage.className = 'project-dialog-image';
    content.append(fullImage);
  }

  const fullDetails = details.cloneNode(true);
  fullDetails.hidden = false;
  fullDetails.className = 'project-dialog-details';
  content.append(fullDetails);
  dialog.showModal();
}

function updatePageContent(nextMain, nextTitle, nextDescription) {
  document.querySelectorAll('.lightbox').forEach((lightbox) => lightbox.remove());
  pageMain.classList.remove('is-entering');
  void pageMain.offsetWidth;
  pageMain.innerHTML = nextMain.innerHTML;
  prepareProjectCards(pageMain);
  prepareTimeline(pageMain);
  animateHeroTitle(pageMain);
  pageMain.classList.add('is-entering');
  document.title = nextTitle;

  const description = document.querySelector('meta[name="description"]');
  if (description && nextDescription) {
    description.content = nextDescription;
  }

  applyTheme(document.documentElement.dataset.theme);
  updateActiveNavigation();
  scheduleActiveSectionUpdate();
  observeSectionEntrances();
  window.scrollTo(0, 0);
}

async function navigateTo(url, addHistoryEntry = true) {
  navigationController?.abort();
  const controller = new AbortController();
  navigationController = controller;

  let page;
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Page request failed with status ${response.status}`);
    }

    page = new DOMParser().parseFromString(await response.text(), 'text/html');
  } catch (error) {
    if (controller.signal.aborted) {
      return;
    }

    console.error(`Unable to load ${url.href}; falling back to regular navigation.`, error);
    window.location.assign(url.href);
    return;
  }

  const nextMain = page.querySelector('.page-main');
  if (!nextMain) {
    console.error(`Unable to load ${url.href}: the page has no main content area.`);
    window.location.assign(url.href);
    return;
  }

  const update = () => updatePageContent(
    nextMain,
    page.title,
    page.querySelector('meta[name="description"]')?.content
  );

  if (addHistoryEntry) {
    window.history.pushState({}, '', url);
  }

  update();

  if (url.hash) {
    const target = document.getElementById(url.hash.slice(1));
    if (target) {
      target.scrollIntoView();
      updateActiveNavigation(target.id);
    }
  }
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) {
    return;
  }

  const menuToggle = event.target.closest('.menu-toggle');
  if (menuToggle) {
    setMenuOpen(!sidebar.querySelector('.sidebar')?.classList.contains('is-menu-open'));
    return;
  }

  if (event.target.closest('.menu-backdrop')) {
    setMenuOpen(false, true);
    return;
  }

  const themeToggle = event.target.closest('.theme-toggle');
  if (themeToggle) {
    const nextTheme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    return;
  }

  const projectTrigger = event.target.closest('.project-card-trigger');
  if (projectTrigger) {
    openProjectDialog(projectTrigger);
    return;
  }

  const link = event.target.closest('a');
  if (!link) {
    return;
  }

  if (link.matches('.side-nav a')) {
    updateActiveNavigation(new URL(link.href, window.location.href).hash.slice(1));
    if (sidebar.querySelector('.sidebar')?.classList.contains('is-menu-open')) {
      setMenuOpen(false);
    }
  }

  if (link.matches('.nav-profile') && sidebar.querySelector('.sidebar')?.classList.contains('is-menu-open')) {
    setMenuOpen(false);
  }

  if (!sidebarLoaded || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download')) {
    return;
  }

  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin || !url.pathname.endsWith('.html') || url.pathname === window.location.pathname) {
    return;
  }

  event.preventDefault();
  navigateTo(url);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && projectDialog?.open) {
    projectDialog.close();
    return;
  }

  const menuContainer = sidebar.querySelector('.sidebar');
  if (!menuContainer?.classList.contains('is-menu-open')) {
    return;
  }

  if (event.key === 'Escape') {
    setMenuOpen(false, true);
    return;
  }

  if (event.key === 'Tab') {
    const menuToggle = sidebar.querySelector('.menu-toggle');
    const focusableElements = [
      ...sidebar.querySelectorAll('.nav-panel a[href], .nav-panel button:not([disabled])'),
      menuToggle
    ].filter(Boolean);
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    } else if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  }
});

window.addEventListener('popstate', () => {
  navigateTo(new URL(window.location.href), false);
});

window.addEventListener('scroll', scheduleActiveSectionUpdate, { passive: true });
window.addEventListener('resize', () => {
  if (!window.matchMedia('(max-width: 1050px)').matches) {
    setMenuOpen(false);
  } else {
    updateMenuAccessibility();
  }
  scheduleActiveSectionUpdate();
});

prepareProjectCards(document);
prepareTimeline(document);
animateHeroTitle(document);
applyTheme('dark');
observeSectionEntrances();
loadSidebar();
