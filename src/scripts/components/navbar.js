// components/navbar.js

// Export the initNavbar function so it can be imported and run elsewhere.
export const initNavbar = () => {
    // Get all desktop navbar trigger elements and convert the NodeList into an array.
    const triggers = [...document.querySelectorAll('.ff-navbar-trigger')];

    // Get the main submenu wrapper by its ID.
    const submenu = document.getElementById('ff-submenu');

    // Get all submenu panels and convert the NodeList into an array.
    const panels = [...document.querySelectorAll('.ff-submenu-panel')];

    // Get the main navbar content wrapper.
    const navbarContent = document.querySelector('.ff-navbar-content');

    // Get the mobile burger button.
    const burger = document.querySelector('.ff-navbar-burger');

    // Get all breadcrumb elements inside the navbar and convert the NodeList into an array.
    const breadcrumbs = [...document.querySelectorAll('.ff-navbar .breadcrumb')];

    // Get all locale/language dropdown menus and convert the NodeList into an array.
    const localeMenus = [...document.querySelectorAll('.w-locales-list')];

    // Desktop submenu closing transition in milliseconds (matches the clip-path in navbar.css).
    const submenuTransitionDuration = 300;

    // Mobile menu open/close timing, after Apple's mobile global nav: the container takes
    // a third of the viewport height in ms (kept to 133–267ms) and closes after a 53ms delay.
    const getMobileMenuRate = () => Math.min(267, Math.max(133, window.innerHeight / 3));
    const mobileMenuCloseDelay = 53;

    // Time (0–1) at which cubic-bezier(.4, 0, .6, 1) reaches the given progress.
    const menuEaseTimeAt = (progress) => {
        const bezier = (t, p1, p2) => 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3;
        let low = 0;
        let high = 1;
        for (let i = 0; i < 20; i += 1) {
            const mid = (low + high) / 2;
            if (bezier(mid, 0, 1) < progress) low = mid;
            else high = mid;
        }
        return bezier((low + high) / 2, 0.4, 0.6);
    };

    // On close, the navbar turns translucent again once the collapsing container's bottom edge
    // has moved up to the middle of the viewport.
    const getNavbarCloseDelay = () => {
        const rect = submenu.getBoundingClientRect();
        if (!rect.height) return mobileMenuCloseDelay;
        const keptShare = (window.innerHeight / 2 - rect.top) / rect.height;
        const collapsed = Math.min(1, Math.max(0, 1 - keptShare));
        return mobileMenuCloseDelay + menuEaseTimeAt(collapsed) * getMobileMenuRate();
    };

    // Moving between the mobile menu and its sub-panels, after Apple's mobile global nav: the
    // old panel fades out and moves 8px against the direction of travel over 160ms, and the new
    // one fades in from 8px the other side over 160ms, starting 107ms in.
    const mobilePanelSwitch = { duration: 160, delay: 107, offset: 8, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' };
    let mobilePanelSwitchCleanup = null;

    const animateMobilePanelSwitch = (fromPanel, toPanel, direction, fromBox) => {
        mobilePanelSwitchCleanup?.();
        if (!fromPanel || !toPanel || fromPanel === toPanel) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        // Keep the old panel where and as it was on screen while it leaves (its layout rules
        // need .is-active); the new one starts at the top.
        fromPanel.classList.add('is-leaving');
        Object.assign(fromPanel.style, {
            top: `${fromBox.top}px`,
            left: `${toPanel.offsetLeft}px`,
            width: `${toPanel.offsetWidth}px`,
            height: `${fromBox.height}px`,
            display: fromBox.display,
        });

        const { duration, delay, offset, easing } = mobilePanelSwitch;
        const animations = [
            fromPanel.animate(
                [
                    { opacity: 1, transform: 'translateX(0)' },
                    { opacity: 0, transform: `translateX(${-direction * offset}px)` },
                ],
                { duration, easing, fill: 'forwards' }
            ),
            toPanel.animate(
                [
                    { opacity: 0, transform: `translateX(${direction * offset}px)` },
                    { opacity: 1, transform: 'translateX(0)' },
                ],
                { duration, delay, easing, fill: 'backwards' }
            ),
        ];

        const cleanup = () => {
            animations.forEach((animation) => animation.cancel());
            fromPanel.classList.remove('is-leaving');
            fromPanel.style.top = '';
            fromPanel.style.left = '';
            fromPanel.style.width = '';
            fromPanel.style.height = '';
            fromPanel.style.display = '';
            if (mobilePanelSwitchCleanup === cleanup) mobilePanelSwitchCleanup = null;
        };

        mobilePanelSwitchCleanup = cleanup;
        Promise.all(animations.map((animation) => animation.finished))
            .then(cleanup)
            .catch(() => {});
    };

    // Switch the mobile menu to another panel with the animation above (1 = forward, -1 = back).
    const switchMobilePanel = (open, direction) => {
        const fromPanel = submenu.querySelector('.ff-submenu-panel.is-active');
        const fromBox = fromPanel && {
            top: fromPanel.offsetTop - submenu.scrollTop,
            height: fromPanel.offsetHeight,
            display: getComputedStyle(fromPanel).display,
        };
        open();
        submenu.scrollTop = 0;
        const toPanel = submenu.querySelector('.ff-submenu-panel.is-active');
        if (!isDesktop()) animateMobilePanelSwitch(fromPanel, toPanel, direction, fromBox);
    };

    // Number the mobile menu rows for the staggered entrance (--ff-menu-item / --ff-menu-items).
    const mobileMenuRows = [
        ...submenu?.querySelectorAll(
            '[data-panel="mobile"] :is(.ff-mobile-menu-trigger, .ff-submenu-bottom-menu > a, .w-locales-item)'
        ) ?? [],
    ];
    mobileMenuRows.forEach((row, index) => {
        row.style.setProperty('--ff-menu-item', index);
        row.style.setProperty('--ff-menu-items', mobileMenuRows.length);
    });

    // Store the active timeout used when closing the submenu.
    let closeMenuTimer = null;

    // Track whether page scrolling is currently locked.
    let isPageScrollLocked = false;

    // Callbacks that put each panel's inner switcher back on its first item.
    const panelSwitcherResets = [];

    // Delay before a desktop menu closes after the cursor leaves it (submenu and language menu).
    const hoverCloseDelay = 250;

    // Store the pending hover-close timeout.
    let hoverCloseTimer = null;

    // Cancel a pending hover close (e.g. the cursor came back or another menu opened).
    const cancelHoverClose = () => {
        if (hoverCloseTimer) {
            window.clearTimeout(hoverCloseTimer);
            hoverCloseTimer = null;
        }
    };

    // Run a close callback after the hover-close delay, replacing any pending one.
    const scheduleHoverClose = (close) => {
        cancelHoverClose();
        hoverCloseTimer = window.setTimeout(() => {
            hoverCloseTimer = null;
            close();
        }, hoverCloseDelay);
    };

    // Delay before a desktop navbar item reacts to hover (hover intent), so brushing past
    // an item on the way somewhere else doesn't open (or close) a menu.
    const hoverOpenDelay = 100;

    // Store the pending hover timeout and the item it belongs to.
    let hoverOpenTimer = null;
    let hoverOpenTarget = null;

    // Cancel a pending hover action, optionally only if it belongs to the given item.
    const cancelHoverOpen = (target = null) => {
        if (target && target !== hoverOpenTarget) return;
        if (hoverOpenTimer) window.clearTimeout(hoverOpenTimer);
        hoverOpenTimer = null;
        hoverOpenTarget = null;
    };

    // Run a hover action after the delay, replacing any pending one.
    const scheduleHoverOpen = (target, action) => {
        cancelHoverOpen();
        hoverOpenTarget = target;
        hoverOpenTimer = window.setTimeout(() => {
            hoverOpenTimer = null;
            hoverOpenTarget = null;
            action();
        }, hoverOpenDelay);
    };

    // Stop running the function if the submenu element does not exist.
    if (!submenu) return;

    // Check whether the viewport is desktop-sized.
    const isDesktop = () => window.innerWidth >= 992;

    // Check whether the main submenu is currently open.
    const isMainSubmenuOpen = () => submenu.classList.contains('is-open');

    // Find a submenu panel by its data-panel value.
    const getPanelByName = (panelName) =>
        panels.find((panel) => panel.dataset.panel === panelName) || null;

    // Get all mobile submenu trigger elements.
    const getMobileTriggers = () =>
        [...document.querySelectorAll('.ff-mobile-menu-trigger')];

    // Set the aria-expanded state and active class for a group of elements.
    const setExpandedState = (elements, isExpanded) => {
        // Loop through every element passed into the helper.
        elements.forEach((element) => {
            // Update the accessibility expanded state.
            element.setAttribute('aria-expanded', String(isExpanded));

            // Add or remove the active class based on the expanded state.
            element.classList.toggle('is-active', isExpanded);
        });
    };

    // Prevent the page from scrolling.
    const lockPageScroll = () => {
        // Do nothing if the page is already locked.
        if (isPageScrollLocked) return;

        // Hide overflow on the root element and body to prevent scrolling.
        document.documentElement.style.overflow = 'hidden';
        document.body.style.overflow = 'hidden';

        // Store that the page is now scroll-locked.
        isPageScrollLocked = true;
    };

    // Allow the page to scroll again.
    const unlockPageScroll = () => {
        // Do nothing if the page is not currently locked.
        if (!isPageScrollLocked) return;

        // Clear the overflow styles so the page can scroll normally again.
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';

        // Store that the page is no longer scroll-locked.
        isPageScrollLocked = false;
    };

    // Update body, navbar, and scroll-lock state based on open menus.
    const updateBodyOverlayState = () => {
        // Check whether any locale menu is currently active.
        const hasOpenLocaleMenu = localeMenus.some((menu) =>
            menu.classList.contains('is-active')
        );

        // The overlay should be open if the submenu or a locale menu is open.
        const shouldBeOpen = isMainSubmenuOpen() || hasOpenLocaleMenu;

        // Add or remove the body overlay class.
        document.body.classList.toggle('ff-submenu-open', shouldBeOpen);

        // Add or remove the navbar content open class if the element exists.
        navbarContent?.classList.toggle('ff-navbar-content--open', shouldBeOpen);

        // Lock page scroll when an overlay is open.
        if (shouldBeOpen) {
            lockPageScroll();
        } else {
            // Unlock page scroll when no overlay is open.
            unlockPageScroll();
        }
    };

    // Close all locale menus, optionally leaving one menu open.
    const closeLocaleMenus = (exceptMenu = null) => {
        // Loop through every locale menu.
        localeMenus.forEach((menu) => {
            // Skip the menu passed as the exception.
            if (exceptMenu && menu === exceptMenu) return;

            // Remove the active state from the menu.
            menu.classList.remove('is-active');

            // Get the menu's dropdown toggle.
            const toggle = menu.querySelector('.w-dropdown-toggle');

            // Get the menu's dropdown list.
            const list = menu.querySelector('.w-dropdown-list');

            // Update the toggle accessibility state if the toggle exists.
            toggle?.setAttribute('aria-expanded', 'false');

            // Remove Webflow's open class from the toggle if it exists.
            toggle?.classList.remove('w--open');

            // Remove Webflow's open class from the dropdown list if it exists.
            list?.classList.remove('w--open');
        });

        // Refresh the body overlay and scroll-lock state.
        updateBodyOverlayState();
    };

    // Reset all submenu panels, triggers, breadcrumbs, and the burger button.
    const resetPanelsAndTriggers = () => {
        // Remove the active state from every submenu panel.
        panels.forEach((panel) => panel.classList.remove('is-active'));

        // Mark all desktop triggers as collapsed and inactive.
        setExpandedState(triggers, false);

        // Mark all mobile triggers as collapsed and inactive.
        setExpandedState(getMobileTriggers(), false);

        // Mark all breadcrumbs as collapsed and inactive.
        setExpandedState(breadcrumbs, false);

        // Mark the burger button as collapsed if it exists.
        burger?.setAttribute('aria-expanded', 'false');

        // Remove the burger open class if the burger button exists.
        burger?.classList.remove('is-open');

        // Put every inner panel switcher back on its first item.
        panelSwitcherResets.forEach((reset) => reset());
    };

    // Close the main submenu.
    const closeMenu = () => {
        // Drop any safe zone or held trigger switch.
        clearSafeZone();

        // Clear any existing close timer.
        if (closeMenuTimer) {
            window.clearTimeout(closeMenuTimer);
            closeMenuTimer = null;
        }

        // If the submenu is already closed, reset state and stop.
        if (!isMainSubmenuOpen()) {
            resetPanelsAndTriggers();
            updateBodyOverlayState();
            return;
        }

        // Mobile: hold the navbar's solid background until the container is half collapsed.
        if (!isDesktop()) {
            navbarContent?.style.setProperty('--ff-navbar-close-delay', `${getNavbarCloseDelay()}ms`);
        }

        // Remove the class that visually opens the submenu.
        submenu.classList.remove('is-open');

        // Drop keyboard/click focus from any item inside the closing submenu.
        if (submenu.contains(document.activeElement)) {
            document.activeElement.blur();
        }

        // Clear the desktop triggers' active state now, like the language selector does,
        // rather than after the panel's fade-out.
        setExpandedState(triggers, false);

        // Switch the burger back from the close icon right away, not after the fade-out.
        burger?.classList.remove('is-open');
        burger?.setAttribute('aria-expanded', 'false');

        // Refresh the body overlay and scroll-lock state.
        updateBodyOverlayState();

        // Wait for the closing transition before fully resetting internal states.
        closeMenuTimer = window.setTimeout(() => {
            // Only reset if the submenu has not reopened during the transition.
            if (!isMainSubmenuOpen()) {
                resetPanelsAndTriggers();
            }

            // Clear the timer reference after it has finished.
            closeMenuTimer = null;
        }, isDesktop() ? submenuTransitionDuration : getMobileMenuRate() + mobileMenuCloseDelay);
    };

    // Open a locale/language dropdown menu.
    const openLocaleMenu = (menu) => {
        // Do nothing if no menu was provided.
        if (!menu) return;

        // Cancel a pending hover close.
        cancelHoverClose();

        // Check whether the locale menu is inside the mobile submenu area.
        const isInsideMobileSubmenu = Boolean(menu.closest('.ff-submenu-bottom-menu'));

        // Close the main submenu before opening desktop locale menus.
        if (!isInsideMobileSubmenu) {
            closeMenu();
        }

        // Close every other locale menu.
        closeLocaleMenus(menu);

        // Mark this locale menu as active.
        menu.classList.add('is-active');

        // Get the menu's dropdown toggle.
        const toggle = menu.querySelector('.w-dropdown-toggle');

        // Get the menu's dropdown list.
        const list = menu.querySelector('.w-dropdown-list');

        // Mark the dropdown toggle as expanded if it exists.
        toggle?.setAttribute('aria-expanded', 'true');

        // Add Webflow's open class to the toggle if it exists.
        toggle?.classList.add('w--open');

        // Add Webflow's open class to the dropdown list if it exists.
        list?.classList.add('w--open');

        // Refresh the body overlay and scroll-lock state.
        updateBodyOverlayState();
    };

    // Toggle a locale/language dropdown menu open or closed.
    const toggleLocaleMenu = (menu) => {
        // Do nothing if no menu was provided.
        if (!menu) return;

        // Close all locale menus if this one is already open.
        if (menu.classList.contains('is-active')) {
            closeLocaleMenus();
        } else {
            // Otherwise, open this locale menu.
            openLocaleMenu(menu);
        }
    };

    // Close the submenu when the mouse leaves the submenu area on desktop.
    const closeSubmenuOnMouseLeave = (event) => {
        // Only run this behaviour on desktop.
        if (!isDesktop()) return;

        // Get the element the mouse moved into.
        const nextElement = event.relatedTarget;

        // Close the menu (after the delay) if the mouse did not move into another element.
        if (!nextElement) {
            scheduleHoverClose(closeMenu);
            return;
        }

        // Check whether the mouse moved to somewhere inside the submenu.
        const movedInsideSubmenu = submenu.contains(nextElement);

        // Check whether the mouse moved to a navbar trigger.
        const movedToTrigger = nextElement.closest?.('.ff-navbar-trigger');

        // Check whether the mouse moved to a locale menu.
        const movedToLocaleMenu = nextElement.closest?.('.w-locales-list');

        // Close the menu if the mouse moved outside all allowed navbar areas.
        if (!movedInsideSubmenu && !movedToTrigger && !movedToLocaleMenu) {
            scheduleHoverClose(closeMenu);
        }
    };

    // Initialize internal panel switchers inside a submenu panel.
    const initPanelSwitchers = (scope) => {
        // Avoid attaching duplicate event listeners to the same panel.
        if (scope.dataset.panelSwitchersInitialized === 'true') return;

        // Get all links that switch between inner content panels.
        const switchLinks = [...scope.querySelectorAll('[data-panel-switch]')];

        // Get all inner content panels that can be switched.
        const contentPanels = [...scope.querySelectorAll('[data-panel-content]')];

        // Stop if the panel does not contain switch links or content panels.
        if (!switchLinks.length || !contentPanels.length) return;

        // Undo a crossfade still in progress.
        let crossfadeCleanup = null;

        // Activate the matching inner content panel. With `crossfade`, the outgoing content
        // stays on top of the incoming one and fades out (150ms), so nothing goes blank.
        const activatePanel = (panelName, crossfade = false) => {
            // Finish any crossfade still running.
            crossfadeCleanup?.();

            // The content currently showing, if it is about to be replaced.
            const outgoing = crossfade
                ? contentPanels.find(
                    (panel) =>
                        panel.classList.contains('is-active') &&
                        panel.dataset.panelContent !== panelName
                )
                : null;

            // Update active state on each switch link.
            switchLinks.forEach((link) => {
                // Mark the link as active if it matches the requested panel.
                link.classList.toggle(
                    'is-active',
                    link.dataset.panelSwitch === panelName
                );
            });

            // Update visibility and active state on each content panel.
            contentPanels.forEach((panel) => {
                // Check whether this content panel matches the requested panel.
                const isActive = panel.dataset.panelContent === panelName;

                // Show the matching panel and hide the others.
                panel.style.display = isActive ? 'block' : 'none';

                // Add or remove the active class based on whether this panel matches.
                panel.classList.toggle('is-active', isActive);
            });

            // Crossfade: lay the outgoing content over the incoming one and fade it out.
            const incoming = contentPanels.find(
                (panel) => panel.dataset.panelContent === panelName
            );
            const prefersReducedMotion = window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches;

            if (!outgoing || !incoming || prefersReducedMotion) return;

            Object.assign(outgoing.style, {
                display: 'block',
                position: 'absolute',
                top: `${incoming.offsetTop}px`,
                left: `${incoming.offsetLeft}px`,
                width: `${incoming.offsetWidth}px`,
                zIndex: '1',
                pointerEvents: 'none',
            });

            const fadeOut = outgoing.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: 150,
                easing: 'ease',
                fill: 'forwards',
            });

            const cleanup = () => {
                fadeOut.cancel();
                Object.assign(outgoing.style, {
                    display: outgoing.classList.contains('is-active') ? 'block' : 'none',
                    position: '',
                    top: '',
                    left: '',
                    width: '',
                    zIndex: '',
                    pointerEvents: '',
                });
                if (crossfadeCleanup === cleanup) crossfadeCleanup = null;
            };

            crossfadeCleanup = cleanup;
            fadeOut.finished.then(cleanup).catch(() => {});
        };

        // Attach hover and focus handlers to every switch link.
        switchLinks.forEach((link) => {
            // Create a reusable handler for mouseenter and focus events.
            const handlePanelSwitch = () => {
                // Get the panel name from the link's data attribute.
                const panelName = link.dataset.panelSwitch;

                // Stop if there is no panel name.
                if (!panelName) return;

                // Activate the matching content panel, crossfading from the current one.
                activatePanel(panelName, true);
            };

            // Switch panels when the user hovers over the link.
            link.addEventListener('mouseenter', handlePanelSwitch);

            // Switch panels when the link receives keyboard focus.
            link.addEventListener('focus', handlePanelSwitch);
        });

        // Activate the first switch link's panel by default.
        activatePanel(switchLinks[0].dataset.panelSwitch);

        // Return to the first item whenever the menu is reset (closed or reopened).
        panelSwitcherResets.push(() => activatePanel(switchLinks[0].dataset.panelSwitch));

        // Mark this panel as initialized to prevent duplicate listeners later.
        scope.dataset.panelSwitchersInitialized = 'true';
    };

    // Open a specific submenu panel by name.
    const openPanel = (panelName) => {
        // Stop if no panel name was provided.
        if (!panelName) return null;

        // Cancel a pending hover close.
        cancelHoverClose();

        // Clear any pending close timer.
        if (closeMenuTimer) {
            window.clearTimeout(closeMenuTimer);
            closeMenuTimer = null;
        }

        // Find the panel that matches the requested name.
        const panel = getPanelByName(panelName);

        // Stop if no matching panel exists.
        if (!panel) return null;

        // Close any open locale menus.
        closeLocaleMenus();

        // Remove the active state from all panels.
        panels.forEach((item) => item.classList.remove('is-active'));

        // The rows' entrance only plays when the burger opens the menu, not on the way back
        // from a sub-panel.
        if (panelName !== 'mobile') submenu.classList.remove('is-intro');

        // Open the main submenu wrapper.
        submenu.classList.add('is-open');

        // Mark the selected panel as active.
        panel.classList.add('is-active');

        // Initialize switchers inside this panel if needed.
        initPanelSwitchers(panel);

        // Refresh the body overlay and scroll-lock state.
        updateBodyOverlayState();

        // Return the opened panel.
        return panel;
    };

    // Menu switch animation: the submenu resizes to the new panel while the old panel
    // slides out and the new one slides in from the direction of travel.
    const menuSwitchDuration = 400;
    const menuSwitchEasing = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const menuSwitchOffset = 24;
    let menuSwitchCleanup = null;

    // Position of a menu in the navbar, used for the slide direction.
    const getMenuIndex = (panel) =>
        triggers.findIndex((item) => item.dataset.menu === panel.dataset.panel);

    // Desktop opening (after ramp.com): while the submenu is revealed (CSS clip-path), the
    // panel content fades in and rises 8px.
    const menuIntroEasing = 'cubic-bezier(0.4, 0, 0.2, 1)';
    let menuIntroAnimations = [];

    const cancelMenuIntro = () => {
        menuIntroAnimations.forEach((animation) => animation.cancel());
        menuIntroAnimations = [];
    };

    const animateMenuIntro = (panel) => {
        cancelMenuIntro();

        // Respect reduced-motion preferences.
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        menuIntroAnimations = [
            panel.animate([{ opacity: 0 }, { opacity: 1 }], {
                duration: 250,
                easing: menuIntroEasing,
            }),
            panel.animate([{ transform: 'translateY(8px)' }, { transform: 'translateY(0)' }], {
                duration: 500,
                easing: menuIntroEasing,
            }),
        ];
    };

    const animateMenuSwitch = (fromPanel, toPanel, fromHeight) => {
        // Finish any switch still in progress before starting a new one.
        menuSwitchCleanup?.();

        // Stop the opening animation, so it doesn't fight the switch.
        cancelMenuIntro();

        // Respect reduced-motion preferences.
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        // Slide left-to-right when moving right in the navbar, and the reverse.
        const direction = getMenuIndex(toPanel) > getMenuIndex(fromPanel) ? 1 : -1;

        // Keep the old panel visible on top of the new one while it leaves.
        fromPanel.classList.add('is-leaving');
        Object.assign(fromPanel.style, {
            top: `${toPanel.offsetTop}px`,
            left: `${toPanel.offsetLeft}px`,
            width: `${toPanel.offsetWidth}px`,
        });

        const timing = { duration: menuSwitchDuration, easing: menuSwitchEasing };

        const animations = [
            // Resize the submenu from the old panel's height to the new one's.
            submenu.animate(
                [{ height: `${fromHeight}px` }, { height: `${submenu.offsetHeight}px` }],
                timing
            ),
            // Slide and fade the old panel out.
            fromPanel.animate(
                [
                    { opacity: 1, transform: 'translateX(0)' },
                    { opacity: 0, transform: `translateX(${-direction * menuSwitchOffset}px)` },
                ],
                { ...timing, duration: menuSwitchDuration * 0.6, fill: 'forwards' }
            ),
            // Slide and fade the new panel in.
            toPanel.animate(
                [
                    { opacity: 0, transform: `translateX(${direction * menuSwitchOffset}px)` },
                    { opacity: 1, transform: 'translateX(0)' },
                ],
                timing
            ),
        ];

        const cleanup = () => {
            animations.forEach((animation) => animation.cancel());
            fromPanel.classList.remove('is-leaving');
            fromPanel.style.top = '';
            fromPanel.style.left = '';
            fromPanel.style.width = '';
            if (menuSwitchCleanup === cleanup) menuSwitchCleanup = null;
        };

        menuSwitchCleanup = cleanup;
        Promise.all(animations.map((animation) => animation.finished))
            .then(cleanup)
            .catch(() => {});
    };

    // Open a desktop menu from a navbar trigger.
    const openMenu = (menuName, trigger) => {
        // Remember what was showing, to animate the switch to the new menu.
        const wasOpen = isMainSubmenuOpen();
        const previousPanel = panels.find((item) => item.classList.contains('is-active'));
        const previousHeight = submenu.offsetHeight;

        // Reset the current active navbar state.
        resetPanelsAndTriggers();

        // Open the requested submenu panel.
        const panel = openPanel(menuName);

        // Stop if the requested panel could not be opened.
        if (!panel) return;

        // Animate when moving from one open menu to another on desktop, or the opening
        // when no menu was open.
        if (wasOpen && previousPanel && previousPanel !== panel && isDesktop()) {
            animateMenuSwitch(previousPanel, panel, previousHeight);
        } else if (!wasOpen && isDesktop()) {
            animateMenuIntro(panel);
        }

        // Mark the trigger as expanded for accessibility.
        trigger.setAttribute('aria-expanded', 'true');

        // Add the active state to the trigger.
        trigger.classList.add('is-active');
    };

    // Open the mobile burger menu.
    const openBurgerMenu = () => {
        // Reset the current active navbar state.
        resetPanelsAndTriggers();

        // Open the mobile submenu panel.
        const panel = openPanel('mobile');

        // Stop if the mobile panel could not be opened.
        if (!panel) return;

        // Add the open class to the burger button if it exists.
        burger?.classList.add('is-open');

        // Mark the burger button as expanded if it exists.
        burger?.setAttribute('aria-expanded', 'true');

        // Mark breadcrumbs as expanded and active.
        setExpandedState(breadcrumbs, true);
    };

    /*
     * Safe zone (desktop): when the cursor leaves the open menu's trigger, a five-point polygon
     * runs from the trigger's top edge above the exit point out to the navbar's bottom edge at
     * both ends of the menu, then down to the menu's top corners. Starting at the trigger's top
     * edge keeps the zone tall across the neighbouring triggers. While the cursor travels inside it toward the menu,
     * crossing another trigger does not switch panels. The switch still happens if the cursor
     * leaves the zone, moves sideways rather than down, rests on that trigger, or the zone
     * times out.
     */
    const safeZoneRestDelay = 120;
    const safeZoneLifetime = 1000;
    let safeZone = null;
    let pendingTrigger = null;
    let pendingTimer = null;

    const clearPendingTrigger = () => {
        if (pendingTimer) window.clearTimeout(pendingTimer);
        pendingTimer = null;
        pendingTrigger = null;
    };

    const clearSafeZone = () => {
        safeZone = null;
        clearPendingTrigger();
    };

    // Build the polygon from the cursor's exit point; points are in viewport coordinates.
    const createSafeZone = (x, y, trigger) => {
        const navbarRect = navbarContent?.getBoundingClientRect();
        const triggerRect = trigger.getBoundingClientRect();
        const menuRect = submenu.getBoundingClientRect();
        if (!navbarRect || !menuRect.width) return null;

        // The navbar's bottom edge, clamped so the polygon never folds over the exit point.
        const edgeY = Math.max(navbarRect.bottom, y);

        return {
            expiresAt: performance.now() + safeZoneLifetime,
            points: [
                [x, Math.min(triggerRect.top, y)],
                [menuRect.right, edgeY],
                [menuRect.right, menuRect.top],
                [menuRect.left, menuRect.top],
                [menuRect.left, edgeY],
            ],
        };
    };

    // Ray-casting point-in-polygon test.
    const isInsideSafeZone = (x, y) => {
        if (!safeZone || performance.now() > safeZone.expiresAt) return false;
        const { points } = safeZone;
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
            const [xi, yi] = points[i];
            const [xj, yj] = points[j];
            if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
                inside = !inside;
            }
        }
        return inside;
    };

    // Open the trigger the cursor ended up on, once it is clear that is the intent.
    // A pending navbar item without a menu (Pricing, Login, Demo) closes the menu instead.
    const commitPendingTrigger = () => {
        const trigger = pendingTrigger;
        clearSafeZone();
        if (!trigger || !isDesktop()) return;

        if (trigger.dataset.menu) {
            openMenu(trigger.dataset.menu, trigger);
        } else {
            closeMenu();
        }
    };

    // Switch if the cursor rests on the pending trigger.
    const restartPendingTimer = () => {
        if (pendingTimer) window.clearTimeout(pendingTimer);
        pendingTimer = window.setTimeout(commitPendingTrigger, safeZoneRestDelay);
    };

    /*
     * Recent cursor positions, to tell a move toward the menu (down) from a sideways move
     * along the navbar. Sideways moves switch panels straight away, with no rest delay.
     */
    const pointerTrail = [];
    const pointerTrailLength = 4;
    const minDownwardRatio = 0.2;

    const isHeadingToMenu = () => {
        if (pointerTrail.length < 2) return true;
        const [fromX, fromY] = pointerTrail[0];
        const [toX, toY] = pointerTrail[pointerTrail.length - 1];
        const dx = Math.abs(toX - fromX);
        const dy = toY - fromY;
        return dy > 0 && dy >= dx * minDownwardRatio;
    };

    document.addEventListener('mousemove', (event) => {
        pointerTrail.push([event.clientX, event.clientY]);
        if (pointerTrail.length > pointerTrailLength) pointerTrail.shift();

        if (!pendingTrigger) return;

        if (isInsideSafeZone(event.clientX, event.clientY) && isHeadingToMenu()) {
            restartPendingTimer();
        } else {
            commitPendingTrigger();
        }
    });

    /*
     * Navbar items without a menu (Pricing, Login, Demo) close the open menu on hover, like
     * moving to another trigger switches it. The locale menu already closes it when it opens.
     * Inside the safe zone, while heading for the menu, the close is held the same way.
     */
    const menuClosingItems = [
        ...(navbarContent?.querySelectorAll('.ff-navbar-cta > *') ?? []),
    ].filter(
        (item) =>
            !item.matches('.w-locales-list, .ff-navbar-burger') &&
            !item.querySelector('.w-locales-list')
    );

    menuClosingItems.forEach((item) => {
        item.addEventListener('mouseenter', (event) => {
            if (!isDesktop() || !isMainSubmenuOpen()) return;

            if (isInsideSafeZone(event.clientX, event.clientY) && isHeadingToMenu()) {
                pendingTrigger = item;
                restartPendingTimer();
                return;
            }

            // Close the menu once the cursor has rested on the item.
            clearSafeZone();
            scheduleHoverOpen(item, closeMenu);
        });

        item.addEventListener('mouseleave', () => {
            if (pendingTrigger === item) clearPendingTrigger();
            cancelHoverOpen(item);
        });
    });

    // Attach event listeners to each desktop navbar trigger.
    triggers.forEach((trigger) => {
        // Open the menu on hover for desktop users.
        trigger.addEventListener('mouseenter', (event) => {
            // Ignore hover behaviour on tablet/mobile.
            if (!isDesktop()) return;

            // Crossing another trigger on the way to the open menu: hold the switch.
            const isOtherTrigger = !trigger.classList.contains('is-active');
            if (
                isOtherTrigger &&
                isMainSubmenuOpen() &&
                isInsideSafeZone(event.clientX, event.clientY) &&
                isHeadingToMenu()
            ) {
                pendingTrigger = trigger;
                restartPendingTimer();
                return;
            }

            // Open the menu connected to this trigger, once the cursor has rested on it.
            clearSafeZone();
            scheduleHoverOpen(trigger, () => openMenu(trigger.dataset.menu, trigger));
        });

        // Leaving the open menu's trigger starts a safe zone toward the menu.
        trigger.addEventListener('mouseleave', (event) => {
            // Leaving before the hover delay ends: don't open the menu.
            cancelHoverOpen(trigger);

            if (pendingTrigger === trigger) {
                clearPendingTrigger();
                return;
            }

            if (!isDesktop() || !isMainSubmenuOpen()) return;
            if (!trigger.classList.contains('is-active')) return;

            safeZone = createSafeZone(event.clientX, event.clientY, trigger);
        });

        // Toggle the menu when the trigger is clicked.
        trigger.addEventListener('click', (event) => {
            // Prevent the click from bubbling to the document click handler.
            event.stopPropagation();

            // A click acts straight away; drop the pending hover action.
            cancelHoverOpen();

            // Get the menu name from the trigger's data-menu attribute.
            const menuName = trigger.dataset.menu;

            // Find the panel connected to this trigger.
            const panel = getPanelByName(menuName);

            // Check whether this trigger's panel is already active and open.
            const isAlreadyOpen =
                panel?.classList.contains('is-active') && isMainSubmenuOpen();

            // Close the menu if the active panel was clicked again.
            if (isAlreadyOpen) {
                closeMenu();
            } else {
                // Otherwise, open the selected menu.
                openMenu(menuName, trigger);
            }
        });
    });

    // Attach a click handler to the burger button if it exists.
    burger?.addEventListener('click', (event) => {
        // Prevent the click from bubbling to the document click handler.
        event.stopPropagation();

        // Close any open locale menus before toggling the burger menu.
        closeLocaleMenus();

        // Close the menu if it is open, whether it shows the main mobile list or a
        // sub-panel (Platform, Partnerships, ...): the burger is an X in both cases.
        if (isMainSubmenuOpen()) {
            closeMenu();
        } else {
            // Otherwise, open the mobile burger menu: set the container's open/close
            // duration and play the rows' entrance (not used by the back links).
            submenu.style.setProperty('--ff-menu-rate', `${getMobileMenuRate()}ms`);
            submenu.classList.add('is-intro');
            openBurgerMenu();
        }
    });

    // Attach click handlers to breadcrumbs.
    breadcrumbs.forEach((breadcrumb) => {
        // Reopen the main mobile menu when a breadcrumb is clicked.
        breadcrumb.addEventListener('click', (event) => {
            // Prevent the breadcrumb's default link behaviour.
            event.preventDefault();

            // Prevent the click from bubbling to the document click handler.
            event.stopPropagation();

            // Close any open locale menus.
            closeLocaleMenus();

            // Open the mobile burger menu, sliding back.
            switchMobilePanel(openBurgerMenu, -1);
        });
    });

    // Attach event listeners to each locale/language menu.
    localeMenus.forEach((menu) => {
        // Get the locale menu's dropdown toggle.
        const toggle = menu.querySelector('.w-dropdown-toggle');

        // Get the locale menu's dropdown list.
        const list = menu.querySelector('.w-dropdown-list');

        // Stop if the menu does not have a toggle.
        if (!toggle) return;

        // Open the locale menu on hover for desktop users.
        menu.addEventListener('mouseenter', () => {
            // Only use hover behaviour on desktop.
            if (!isDesktop()) return;

            // Already open (the cursor came back): just keep it open.
            if (menu.classList.contains('is-active')) {
                cancelHoverClose();
                return;
            }

            // Open once the cursor has rested on the selector.
            scheduleHoverOpen(menu, () => openLocaleMenu(menu));
        });

        // Close the locale menu when the cursor leaves it on desktop,
        // matching the behaviour of the other navbar menus.
        menu.addEventListener('mouseleave', () => {
            // Only use hover behaviour on desktop.
            if (!isDesktop()) return;

            // Leaving before the hover delay ends: don't open the menu.
            cancelHoverOpen(menu);

            // Close the menu (after the delay) if it is open.
            if (menu.classList.contains('is-active')) {
                scheduleHoverClose(closeLocaleMenus);
            }
        });

        // Toggle the locale menu when its toggle is clicked.
        toggle.addEventListener('click', (event) => {
            // Prevent the default dropdown behaviour.
            event.preventDefault();

            // Prevent the click from bubbling to the document click handler.
            event.stopPropagation();

            // A click acts straight away; drop the pending hover action.
            cancelHoverOpen();

            // Toggle this locale menu open or closed.
            toggleLocaleMenu(menu);
        });

        // Prevent clicks inside the dropdown list from closing the menu.
        list?.addEventListener('click', (event) => {
            // Stop dropdown-list clicks from bubbling upward.
            event.stopPropagation();
        });
    });

    // Close the submenu when the mouse leaves it on desktop.
    submenu.addEventListener('mouseleave', closeSubmenuOnMouseLeave);

    // Keep the submenu open if the cursor comes back before the close delay ends.
    submenu.addEventListener('mouseenter', () => {
        clearSafeZone();
        if (isDesktop() && isMainSubmenuOpen()) cancelHoverClose();
    });

    // Close open menus (after the same delay) when the cursor leaves the page window,
    // e.g. moving from a navbar item up to the browser tabs or address bar.
    document.addEventListener('mouseout', (event) => {
        // Only when the pointer left the window, not when it moved between elements.
        if (event.relatedTarget || !isDesktop()) return;

        const hasOpenLocaleMenu = localeMenus.some((menu) =>
            menu.classList.contains('is-active')
        );

        if (isMainSubmenuOpen()) {
            scheduleHoverClose(closeMenu);
        } else if (hasOpenLocaleMenu) {
            scheduleHoverClose(closeLocaleMenus);
        }
    });

    // Handle clicks inside the submenu.
    submenu.addEventListener('click', (event) => {
        // Check whether the clicked item is a mobile submenu trigger.
        const mobileTrigger = event.target.closest('.ff-mobile-menu-trigger');

        // Handle mobile submenu trigger clicks.
        if (mobileTrigger) {
            // Prevent the click from bubbling to the document click handler.
            event.stopPropagation();

            // Get the target menu name from the mobile trigger.
            const menuName = mobileTrigger.dataset.menu;

            // Stop if no menu name exists.
            if (!menuName) return;

            // Close any open locale menus.
            closeLocaleMenus();

            // Open the selected submenu panel, sliding forward.
            switchMobilePanel(() => openPanel(menuName), 1);

            // Stop running the rest of the submenu click handler.
            return;
        }

        // Prevent general submenu clicks from closing the menu.
        event.stopPropagation();
    });

    // Handle clicks anywhere in the document.
    document.addEventListener('click', (event) => {
        // Check whether the click happened on a desktop navbar trigger.
        const clickedTrigger = event.target.closest('.ff-navbar-trigger');

        // Check whether the click happened inside the submenu.
        const clickedInsideSubmenu = submenu.contains(event.target);

        // Check whether the click happened on the burger button.
        const clickedBurger = burger?.contains(event.target);

        // Check whether the click happened on a mobile submenu trigger.
        const clickedMobileTrigger = event.target.closest('.ff-mobile-menu-trigger');

        // Check whether the click happened on a navbar breadcrumb.
        const clickedBreadcrumb = event.target.closest('.ff-navbar .breadcrumb');

        // Check whether the click happened inside a locale menu.
        const clickedLocaleMenu = event.target.closest('.w-locales-list');

        // On mobile/tablet (no hover), close locale menus when clicking outside them.
        // On desktop they close on mouseleave instead.
        if (!isDesktop() && !clickedLocaleMenu) {
            closeLocaleMenus();
        }

        // On mobile/tablet, close the submenu when clicking outside navbar elements.
        if (
            !isDesktop() &&
            !clickedTrigger &&
            !clickedInsideSubmenu &&
            !clickedBurger &&
            !clickedBreadcrumb &&
            !clickedMobileTrigger
        ) {
            closeMenu();
        }
    });
};